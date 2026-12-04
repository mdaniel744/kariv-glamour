"""Compare a Kariv XML feed with its German storefront landing pages (read-only)."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal, InvalidOperation
import json
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID
from xml.etree import ElementTree as ET

from crawl_seo import HTML_LIMIT, XML_LIMIT, Page, origin, public_path, request, sitemap

G = "{http://base.google.com/ns/1.0}"


class ProductPage(Page):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.structured = False

    def handle_starttag(self, tag, attrs):
        super().handle_starttag(tag, attrs)
        if tag == "script" and dict(attrs).get("type", "").lower() == "application/ld+json":
            self.structured = True
            self.scripts.append("")

    def handle_data(self, value):
        if self.structured:
            self.scripts[-1] += value

    def handle_endtag(self, tag):
        super().handle_endtag(tag)
        if tag == "script":
            self.structured = False


def product_nodes(value):
    if isinstance(value, list):
        for item in value:
            yield from product_nodes(item)
    if isinstance(value, dict):
        if value.get("@type") == "Product":
            yield value
        if "@graph" in value:
            yield from product_nodes(value["@graph"])


def inspect_feed(xml, site, published, listed, timeout, concurrency):
    channel = ET.fromstring(xml).find("./channel")
    if channel is None or (channel.findtext("language") or "").strip().lower() not in ("de", "de-de"):
        raise ValueError("Expected a German RSS shopping feed")
    items = channel.findall("item")
    if not items:
        raise ValueError("Feed has no offers; landing-page verification is incomplete")
    ids, urls, offers, failures = set(), set(), [], []
    for item in items:
        watch = (item.findtext(G + "id") or "").strip()
        url = item.findtext(G + "link") or item.findtext("link") or ""
        try:
            UUID(watch)
            if watch in ids or url in urls:
                raise ValueError("Duplicate ID or landing URL")
            ids.add(watch)
            urls.add(url)
            path = public_path(url, published, published)
            if not path or not path.startswith("/product/") or url != published + path or path not in listed:
                raise ValueError("Landing URL missing from the German sitemap or outside the canonical product route")
            if item.findtext(G + "canonical_link") != url or item.findtext(G + "availability") not in ("in stock", "in_stock"):
                raise ValueError("Feed canonical link or availability mismatch")
            value = item.findtext(G + "sale_price") or item.findtext(G + "price") or ""
            amount, currency = value.split()
            price = Decimal(amount)
            if currency != "EUR" or not price.is_finite() or price <= 0:
                raise ValueError("Expected a positive EUR offer price")
            offers.append((watch, url, path, price))
        except (InvalidOperation, ValueError) as error:
            failures.append({"id": watch, "url": url, "issue": str(error)})

    def verify(offer):
        watch, url, path, price = offer
        status, _, raw, error = request(site + path, timeout, HTML_LIMIT)
        try:
            if error or status != 200:
                raise ValueError(error or f"HTTP {status}")
            html = ProductPage()
            html.feed(raw.decode("utf-8"))
            html.close()
            if html.canonicals != [url] or html.language.lower().split("-")[0] != "de":
                raise ValueError("Page language or canonical mismatch")
            products = [p for script in html.scripts for p in product_nodes(json.loads(script)) if p.get("url") == url]
            if len(products) != 1:
                raise ValueError("Expected one Product entity with this landing URL")
            sale = products[0].get("offers") or {}
            if not isinstance(sale, dict) or sale.get("url") != url or sale.get("priceCurrency") != "EUR":
                raise ValueError("Offer URL or currency mismatch")
            if Decimal(str(sale.get("price"))) != price or sale.get("availability") != "https://schema.org/InStock":
                raise ValueError("Price or availability differs between the feed and landing page")
            seller = sale.get("seller") or {}
            profile = seller.get("url", "") if isinstance(seller, dict) else ""
            if not seller or not profile.startswith(published + "/dealer-profile/") or not seller.get("name"):
                raise ValueError("Offer is missing the marketplace dealer")
        except (InvalidOperation, UnicodeError, ValueError) as issue:
            return {"id": watch, "url": url, "issue": str(issue)}
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        failures += [row for row in pool.map(verify, offers) if row]
    return {"items": len(items), "distinctIds": len(ids), "landingPagesChecked": len(offers), "failures": failures}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="https://24kariv.com")
    parser.add_argument("--canonical-origin", default="https://24kariv.com")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--xml", type=Path, help="Saved Kariv ECOM XML feed")
    group.add_argument("--feed-url", help="Current XML URL from ECOM")
    parser.add_argument("--concurrency", type=int, choices=range(1, 9), default=3)
    parser.add_argument("--timeout", type=int, default=20)
    args = parser.parse_args()
    if not 1 <= args.timeout <= 120:
        parser.error("Use a timeout of 1–120 seconds")
    try:
        if args.xml:
            xml = args.xml.read_bytes()
        else:
            origin(args.feed_url)
            status, _, xml, err = request(args.feed_url, args.timeout, XML_LIMIT)
            if err or status != 200:
                raise ValueError(err or f"Feed returned HTTP {status}")
        site, published = origin(args.origin), origin(args.canonical_origin)
        if any(urlsplit(url).path not in ("", "/") for url in (args.origin, args.canonical_origin)):
            raise ValueError("Pass origins without a route")
        _, listed, issues = sitemap(site, published, args.timeout)
        if issues:
            raise ValueError(f"Could not verify the sitemap: {issues}")
        result = inspect_feed(xml, site, published, listed, args.timeout, args.concurrency)
    except (ValueError, OSError, ET.ParseError) as error:
        parser.exit(1, str(error) + "\n")
    print(json.dumps(result, indent=2))
    return int(bool(result["failures"]))


if __name__ == "__main__":
    raise SystemExit(main())
