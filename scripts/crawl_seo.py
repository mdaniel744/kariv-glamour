"""Compare public HTML link discovery against the Kariv XML sitemap (Python 3.9+)."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from heapq import heappop, heappush
from html.parser import HTMLParser
from http.client import HTTPException
import json
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urljoin, urlsplit, urlunsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from xml.etree import ElementTree


LOCALES = ("cs", "de", "en")
UTILITY = set("""
    account admin api auth callback cart checkout dashboard dealer-profile forgot-password
    login logout orders portal profile register reset-password search settings sign-in
    sign-out sign-up sso-callback user wishlist
""".split())
REDIRECTS = {301, 302, 303, 307, 308}
HTML_LIMIT = 6 * 1024 * 1024
XML_LIMIT = 52_428_800


def origin(value):
    parts = urlsplit(value)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username is not None or parts.password is not None:
        raise ValueError("Expected an HTTP(S) origin without credentials")
    host = parts.hostname.lower()
    if ":" in host:
        host = "[" + host + "]"
    port = parts.port
    if port and port != (443 if parts.scheme == "https" else 80):
        host += f":{port}"
    return parts.scheme + "://" + host


def public_path(value, base, site):
    try:
        resolved = urljoin(base, value)
        if origin(resolved) != site:
            return None
        parts = urlsplit(resolved)
        decoded = unquote(parts.path)
        if re.search(r"%2f|%5c|%25", parts.path, re.I) or re.search(r"[\x00-\x1f\\]", decoded):
            return None
        if decoded == "/" and not parts.query:
            return "/"
        segments = decoded.strip("/").split("/")
        if segments[0] not in LOCALES or any(s in ("", ".", "..") for s in segments):
            return None
        if any(s.startswith("_") or s.lower() in UTILITY for s in segments[1:]):
            return None
        if re.search(r"\.(?:js|css|json|xml|map|pdf|png|jpe?g|webp|avif|gif|svg|ico|woff2?|zip|mp4)$", decoded, re.I):
            return None
        if parts.query and not (len(segments) == 2 and segments[1] == "shop" and re.fullmatch(r"page=[1-9][0-9]*", parts.query)):
            return None
        path = quote(parts.path, safe="/%:@-._~!$&'()*+,;=")
        return path + ("?" + parts.query if parts.query else "")
    except (TypeError, ValueError):
        return None


class ManualRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(url, timeout, limit):
    req = Request(url, headers={"User-Agent": "Kariv-SEO-QA/1.0", "Accept-Encoding": "identity"})
    try:
        try:
            response = build_opener(ManualRedirect()).open(req, timeout=timeout)
        except HTTPError as exc:
            response = exc
        with response:
            status, headers = response.status, response.headers
            raw = response.read(limit + 1) if status == 200 else b""
            if len(raw) > limit:
                return status, headers, b"", "response-size-limit"
            return status, headers, raw, None
    except (OSError, ValueError, HTTPException) as exc:
        return None, {}, b"", str(exc)


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.canonicals, self.robots = [], [], []
        self.base = None
        self.template_depth = 0

    def handle_endtag(self, tag):
        if tag == "template" and self.template_depth:
            self.template_depth -= 1

    def handle_starttag(self, tag, attrs):
        if tag == "template":
            self.template_depth += 1
        if self.template_depth:
            return
        a = dict(attrs)
        rel = (a.get("rel") or "").lower().split()
        href = a.get("href")
        if tag == "a" and href and "nofollow" not in rel:
            self.links.append(href)
        elif tag == "base" and href and self.base is None:
            self.base = href
        elif tag == "link" and "canonical" in rel:
            self.canonicals.append(href or "")
        elif tag == "meta" and (a.get("name") or "").lower() in ("robots", "googlebot"):
            self.robots.append(a.get("content") or "")


def crawl_page(site, published, path, timeout):
    url = site + path
    status, headers, body, error = request(url, timeout, HTML_LIMIT)
    row = {"path": path, "status": status, "issues": []}
    if error:
        row["error"] = error
        row["issues"].append("fetch-error")
    elif status in REDIRECTS:
        location = headers.get("Location")
        destination = public_path(location, url, site) if location else None
        row.update(location=location, redirectTarget=destination)
        if not destination:
            row["issues"].append("redirect-outside-scope" if location else "missing-redirect-location")
        return row, [destination] if destination else []
    elif status != 200:
        row["issues"].append("http-status")
    elif headers.get_content_type() not in ("text/html", "application/xhtml+xml"):
        row["issues"].append("unexpected-content-type")
    else:
        page = Page()
        try:
            page.feed(body.decode(headers.get_content_charset() or "utf-8", errors="replace"))
            page.close()
            base = urljoin(url, page.base or "")
            canonicals = [urljoin(base, href) if href else "" for href in page.canonicals]
        except (ValueError, LookupError, AssertionError) as exc:
            row.update(error=str(exc), issues=["parse-error"])
            return row, []
        directives = set(re.split(r"[,\s]+", " ".join(page.robots + headers.get_all("X-Robots-Tag", [])).lower()))
        noindex = bool(directives & {"noindex", "none"})
        row.update(canonicals=canonicals, noindex=noindex)
        if not canonicals and not noindex:
            row["issues"].append("missing-canonical")
        if len(canonicals) > 1:
            row["issues"].append("multiple-canonicals")
        if canonicals and any(target != published + path for target in canonicals):
            row["issues"].append("non-self-canonical")
        if not directives & {"nofollow", "none"}:
            return row, sorted({target for href in page.links if (target := public_path(href, base, site))})
    return row, []


def sitemap(site, published, timeout):
    files, listed, issues = ["/sitemap.xml"], set(), []
    for path in files:
        status, _, raw, error = request(site + path, timeout, XML_LIMIT)
        try:
            if error or status != 200:
                raise ValueError(error or f"HTTP {status}")
            root = ElementTree.fromstring(raw)
            kind = root.tag.rsplit("}", 1)[-1]
            if kind not in ("urlset", "sitemapindex"):
                raise ValueError("Unexpected XML root")
            for child in root.findall("{*}" + ("url" if kind == "urlset" else "sitemap")):
                loc = (child.findtext("{*}loc") or "").strip()
                try:
                    parsed = urlsplit(loc)
                    if origin(loc) not in {site, published} or parsed.fragment:
                        raise ValueError("Foreign or invalid loc")
                    target = urlunsplit(("", "", parsed.path, parsed.query, ""))
                    if kind == "sitemapindex":
                        if not re.fullmatch(r"/sitemap(?:[./_-][\w./-]+)?\.xml", target) or ".." in target:
                            raise ValueError("Out-of-scope child sitemap")
                        if target not in files:
                            if len(files) >= 64:
                                raise ValueError("Sitemap file limit reached")
                            files.append(target)
                    else:
                        normalized = public_path(target, site + "/", site)
                        if normalized is None:
                            raise ValueError("Non-public sitemap entry")
                        listed.add(normalized)
                except ValueError as exc:
                    issues.append({"file": path, "loc": loc, "issue": str(exc)})
        except (ElementTree.ParseError, ValueError) as exc:
            issues.append({"file": path, "issue": str(exc)})
    return files, listed, issues


def crawl(site, published, cap, concurrency, timeout):
    files, listed, sitemap_issues = sitemap(site, published, timeout)
    frontier, discovered, pages = [], {}, {}

    def add(path, depth, source, via):
        if path not in discovered or depth < discovered[path]["depth"]:
            discovered[path] = {"depth": depth, "from": source, "via": via}
            # Check the equivalent paths across locales together at each depth.
            # A bounded sample should not spend its entire budget on /cs.
            suffix = path.lstrip("/").partition("/")[2]
            heappush(frontier, (depth, suffix, path))

    for locale in LOCALES:
        add("/" + locale, 0, None, "seed")
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        while frontier and len(pages) < cap:
            depth = frontier[0][0]
            batch = []
            while frontier and frontier[0][0] == depth and len(batch) < min(concurrency, cap - len(pages)):
                _, _, path = heappop(frontier)
                if path not in pages and discovered[path]["depth"] == depth:
                    batch.append(path)
            results = pool.map(lambda path: crawl_page(site, published, path, timeout), batch)
            for path, (row, links) in zip(batch, results):
                row.update(discovered[path])
                pages[path] = row
                redirected = row["status"] in REDIRECTS
                for target in links:
                    add(target, depth if redirected else depth + 1, path, "redirect" if redirected else "anchor")
    for path, row in pages.items():
        target, chain = row.get("redirectTarget"), {path}
        while target and target not in chain and target in pages:
            chain.add(target)
            target = pages[target].get("redirectTarget")
        if target in chain:
            row["issues"].append("redirect-loop")
        if path in listed and row.get("noindex"):
            row["issues"].append("noindex-in-sitemap")
        if path in listed and row["status"] in REDIRECTS:
            row["issues"].append("redirect-in-sitemap")
    pending = sorted(set(discovered) - pages.keys())
    failures = sum((row["status"] != 200 and row["status"] not in REDIRECTS) or "error" in row for row in pages.values())
    return {
        "schemaVersion": 1, "recordedUtc": datetime.now(timezone.utc).isoformat(),
        "origin": site, "canonicalOrigin": published, "seeds": ["/" + loc for loc in LOCALES],
        "limits": {"pages": cap, "concurrency": concurrency, "timeoutSeconds": timeout},
        "summary": {"fetched": len(pages), "discovered": len(discovered), "queuedUnfetched": len(pending),
                    "pageCapReachedWithPendingUrls": bool(pending), "failedReadsOrHttpErrors": failures,
                    "depthOfFetchedUrls": dict(sorted(Counter(row["depth"] for row in pages.values()).items())),
                    "redirects": sum(row["status"] in REDIRECTS for row in pages.values()),
                    "urlsWithIssues": sum(bool(row["issues"]) for row in pages.values()),
                    "sitemapListed": len(listed), "sitemapIssues": len(sitemap_issues), "sitemapReadComplete": not sitemap_issues,
                    "sitemapUndiscovered": len(listed - discovered.keys())},
        "scope": "Observed public HTML anchors and same-origin redirects from the three locale homes. JavaScript is not run. An undiscovered sitemap URL is not proof of an orphan. Page limits, inaccessible responses and sitemap errors limit coverage.",
        "sitemapFiles": files, "sitemapIssues": sitemap_issues,
        "sitemapUndiscoveredPaths": sorted(listed - discovered.keys()),
        "unfetchedDiscoveries": [{"path": path, **discovered[path], "inSitemap": path in listed} for path in pending],
        "pages": [dict(pages[path], inSitemap=path in listed) for path in sorted(pages)],
    }


def compare(previous, current):
    def inventory(report):
        seen = {r["path"] for r in report["pages"] + report["unfetchedDiscoveries"] if r["inSitemap"]}
        return seen, seen | set(report["sitemapUndiscoveredPaths"])

    if previous.get("schemaVersion") != current["schemaVersion"]:
        raise ValueError("Previous report has an incompatible format")
    if previous["canonicalOrigin"] != current["canonicalOrigin"]:
        raise ValueError("Reports must identify the same published site")
    before, before_map = inventory(previous)
    after, after_map = inventory(current)
    fixed = before_map & after_map
    baseline = {r["path"]: r for r in previous["pages"]}
    changed = []
    for row in current["pages"]:
        old = baseline.get(row["path"])
        if old is None:
            continue
        differences = {k: [old.get(k), row.get(k)] for k in ("depth", "status", "issues", "canonicals")
                       if old.get(k) != row.get(k)}
        if differences:
            changed.append({"path": row["path"], "changes": differences})
    return {
        "baselineRecordedUtc": previous["recordedUtc"], "baselineOrigin": previous["origin"],
        "sameLimits": previous["limits"] == current["limits"], "commonSitemapPaths": len(fixed),
        "baselineCoverage": previous["summary"], "currentCoverage": current["summary"],
        "newlyDiscoveredInCommonSitemap": sorted((after - before) & fixed),
        "previouslyDiscoveredOnlyInCommonSitemap": sorted((before - after) & fixed),
        "changedFetchedPages": changed,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="http://localhost:5511")
    parser.add_argument("--canonical-origin", help="Published canonical/sitemap origin for a local preview")
    parser.add_argument("--pages", type=int, default=120)
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--timeout", type=int, default=15)
    parser.add_argument("--output", type=Path, help="JSON report path (default: stdout)")
    parser.add_argument("--compare", type=Path, help="Compare with a previous JSON crawl of the same published site")
    args = parser.parse_args()
    if not (3 <= args.pages <= 50000 and 1 <= args.concurrency <= 8 and 1 <= args.timeout <= 120):
        parser.error("Use 3–50000 pages, 1–8 workers and 1–120 seconds per request")
    try:
        for value in filter(None, (args.origin, args.canonical_origin)):
            if urlsplit(value).path not in ("", "/") or urlsplit(value).query or urlsplit(value).fragment:
                raise ValueError("Pass an origin without a path, query or fragment")
        report = crawl(origin(args.origin), origin(args.canonical_origin or args.origin), args.pages, args.concurrency, args.timeout)
        if args.compare:
            report["comparison"] = compare(json.loads(args.compare.read_text(encoding="utf-8")), report)
    except (ValueError, OSError, KeyError) as exc:
        parser.error(str(exc))
    output = json.dumps(report, ensure_ascii=True, indent=2)
    if args.output:
        args.output.write_text(output + "\n", encoding="utf-8")
        print(json.dumps(report["summary"], sort_keys=True))
    else:
        print(output)


if __name__ == "__main__":
    main()
