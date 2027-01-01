"""Compare public HTML link discovery against the Kariv XML sitemap (Python 3.9+)."""

import argparse
import csv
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


LOCALES = ("cs", "de", "en", "fr", "es")
UTILITY = set("""
    account admin api auth callback cart checkout dashboard forgot-password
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


def has_locale(path):
    return unquote(path).strip("/").split("/", 1)[0].lower() in (*LOCALES, "cz")


def language_of(path):
    prefix = urlsplit(path).path.strip("/").split("/", 1)[0]
    return prefix if prefix in LOCALES else "de"


def legacy_prefix(path):
    first = unquote(path).strip("/").split("/", 1)[0]
    return has_locale(path) and (first != first.lower() or first in ("de", "cz"))


def absolute_canonical(base, href):
    if not href:
        return ""
    parts = urlsplit(urljoin(base, href))
    # HTTP requests to a bare origin and its "/" resource are identical.
    return urlunsplit((parts.scheme, parts.netloc, parts.path or "/", parts.query, parts.fragment))


def public_path(value, base, site, legacy=False):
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
        if any(s in ("", ".", "..") for s in segments):
            return None
        if has_locale(decoded) and parts.path.split('/')[1] != segments[0]:
            return None
        if (legacy and not has_locale(decoded)) or (not legacy and legacy_prefix(decoded)):
            return None
        parts_to_check = segments[1:] if has_locale(decoded) else segments
        if any(s.startswith("_") or s.lower() in UTILITY for s in parts_to_check):
            return None
        if re.search(r"\.(?:js|css|json|xml|map|pdf|png|jpe?g|webp|avif|gif|svg|ico|woff2?|zip|mp4)$", decoded, re.I):
            return None
        if parts.query and not (parts_to_check == ["shop"] and re.fullmatch(r"page=[1-9][0-9]*", parts.query)):
            return None
        path = quote(parts.path, safe="/%:@-._~!$&'()*+,;=")
        return path + ("?" + parts.query if parts.query else "")
    except (TypeError, ValueError):
        return None


class ManualRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(url, timeout, limit):
    # A generic */* request skips document-only authentication redirects.
    # Deliberately start each navigation without a cookie jar. Never follow
    # third-party handshakes or keep their query values in the audit report.
    headers = {"User-Agent": "Kariv-SEO-QA/1.1", "Accept-Encoding": "identity"}
    if urlsplit(url).path.endswith(".xml"):
        headers["Accept"] = "application/xml,text/xml;q=0.9,*/*;q=0.1"
    else:
        headers.update({"Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                        "Sec-Fetch-Dest": "document", "Sec-Fetch-Mode": "navigate"})
    req = Request(url, headers=headers)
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
        self.language, self.hreflang = "", []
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
        elif tag == "html":
            self.language = a.get("lang") or ""
        elif tag == "link" and "hreflang" in a:
            self.hreflang.append(a.get("hreflang"))
        elif tag == "base" and href and self.base is None:
            self.base = href
        elif tag == "link" and "canonical" in rel:
            self.canonicals.append(href or "")
        elif tag == "meta" and (a.get("name") or "").lower() in ("robots", "googlebot"):
            self.robots.append(a.get("content") or "")


def crawl_page(site, published, path, timeout, legacy=False, staging=False):
    url = site + path
    status, headers, body, error = request(url, timeout, HTML_LIMIT)
    row = {"path": path, "status": status, "issues": []}
    if error:
        row["error"] = error
        row["issues"].append("fetch-error")
    elif status in REDIRECTS:
        location = headers.get("Location")
        destination = (public_path(location, url, site, legacy) or
                       public_path(location, url, published, legacy)) if location else None
        row.update(location=location.split("?", 1)[0] if location else None, redirectTarget=destination)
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
            canonicals = [absolute_canonical(base, href) for href in page.canonicals]
        except (ValueError, LookupError, AssertionError) as exc:
            row.update(error=str(exc), issues=["parse-error"])
            return row, []
        directives = set(re.split(r"[,\s]+", " ".join(page.robots + headers.get_all("X-Robots-Tag", [])).lower()))
        noindex = bool(directives & {"noindex", "none"})
        row.update(canonicals=canonicals, noindex=noindex)
        if not legacy:
            if page.language.lower().split("-")[0] != language_of(path):
                row["issues"].append("wrong-html-language")
            if page.hreflang and (len(set(page.hreflang)) != len(page.hreflang)
                    or language_of(path) not in page.hreflang or "x-default" not in page.hreflang
                    or not set(page.hreflang) <= {*LOCALES, "x-default"}):
                row["issues"].append("invalid-hreflang")
            stale = set()
            for href in page.links:
                try:
                    target = urljoin(base, href)
                    if urlsplit(target).scheme in ("http", "https") and origin(target) in {site, published} and legacy_prefix(urlsplit(target).path):
                        stale.add(href)
                except ValueError:
                    row["issues"].append("invalid-anchor")
            if stale:
                row.update(legacyLinks=sorted(stale))
                row["issues"].append("legacy-language-anchor")
        if not canonicals and not noindex:
            row["issues"].append("missing-canonical")
        if len(canonicals) > 1:
            row["issues"].append("multiple-canonicals")
        if canonicals and any(target != published + path for target in canonicals):
            row["issues"].append("non-self-canonical")
        if staging or not directives & {"nofollow", "none"}:
            return row, sorted({target for href in page.links if (target := public_path(href, base, site, legacy)
                                or public_path(href, base, published, legacy))})
    return row, []


def sitemap(site, published, timeout, legacy=False):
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
            if not legacy and any(e.attrib.get("hreflang") not in (None, *LOCALES, "x-default") for e in root.iter()):
                issues.append({"file": path, "issue": "invalid-hreflang"})
            for child in root.findall("{*}" + ("url" if kind == "urlset" else "sitemap")):
                loc = (child.findtext("{*}loc") or "").strip()
                try:
                    parsed = urlsplit(loc)
                    if origin(loc) != published or parsed.fragment:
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
                        normalized = public_path(target, site + "/", site, legacy)
                        if normalized is None:
                            raise ValueError("Non-public sitemap entry")
                        if normalized in listed:
                            raise ValueError("Duplicate sitemap entry")
                        listed.add(normalized)
                except ValueError as exc:
                    issues.append({"file": path, "loc": loc, "issue": str(exc)})
        except (ElementTree.ParseError, ValueError) as exc:
            issues.append({"file": path, "issue": str(exc)})
    return files, listed, issues


def crawl(site, published, cap, concurrency, timeout, legacy=False, verify_sitemap=False, staging=False):
    files, listed, sitemap_issues = sitemap(site, published, timeout, legacy)
    frontier, discovered, pages = [], {}, {}

    def add(path, depth, source, via):
        if path not in discovered or depth < discovered[path]["depth"]:
            discovered[path] = {"depth": depth, "from": source, "via": via}
            # Check the equivalent paths across locales together at each depth.
            # A bounded sample should not spend its entire budget on /cs.
            suffix = path.lstrip("/").partition("/")[2] if legacy else path
            heappush(frontier, (depth, suffix, path))

    seeds = ["/" + locale for locale in LOCALES] if legacy else ["/"]
    for seed in seeds:
        add(seed, 0, None, "seed")
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        while frontier and len(pages) < cap:
            depth = frontier[0][0]
            batch = []
            while frontier and frontier[0][0] == depth and len(batch) < min(concurrency, cap - len(pages)):
                _, _, path = heappop(frontier)
                if path not in pages and discovered[path]["depth"] == depth:
                    batch.append(path)
            results = pool.map(lambda path: crawl_page(site, published, path, timeout, legacy, staging), batch)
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
        if path in listed and row.get("noindex") and not staging:
            row["issues"].append("noindex-in-sitemap")
        if path in listed and row["status"] in REDIRECTS:
            row["issues"].append("redirect-in-sitemap")
    pending = sorted(set(discovered) - pages.keys())
    failures = sum((row["status"] != 200 and row["status"] not in REDIRECTS) or "error" in row for row in pages.values())
    checked = []
    if verify_sitemap:
        with ThreadPoolExecutor(max_workers=concurrency) as pool:
            def check(path):
                row = pages[path] if path in pages else crawl_page(site, published, path, timeout, legacy)[0]
                issues = list(row["issues"])
                if row["status"] != 200:
                    issues.append("sitemap-url-not-200")
                if row.get("canonicals") != [published + path] and "non-self-canonical" not in issues:
                    issues.append("non-self-canonical")
                if row.get("noindex") != staging:
                    issues.append("unexpected-index-directive")
                return {"path": path, "issues": issues} if issues else None
            checked = [row for row in pool.map(check, sorted(listed)) if row]
    return {
        "schemaVersion": 1, "recordedUtc": datetime.now(timezone.utc).isoformat(),
        "origin": site, "canonicalOrigin": published, "seeds": seeds,
        "limits": {"pages": cap, "concurrency": concurrency, "timeoutSeconds": timeout},
        "summary": {"fetched": len(pages), "discovered": len(discovered), "queuedUnfetched": len(pending),
                    "pageCapReachedWithPendingUrls": bool(pending), "failedReadsOrHttpErrors": failures,
                    "depthOfFetchedUrls": dict(sorted(Counter(row["depth"] for row in pages.values()).items())),
                    "redirects": sum(row["status"] in REDIRECTS for row in pages.values()),
                    "urlsWithIssues": sum(bool(row["issues"]) for row in pages.values()),
                    "sitemapListed": len(listed), "sitemapIssues": len(sitemap_issues), "sitemapReadComplete": not sitemap_issues,
                    "sitemapUndiscovered": len(listed - discovered.keys())},
        "scope": "HTML link discovery from the seeds. Sitemap verification checks listed pages independently of click depth.",
        "sitemapVerification": {"checked": len(listed), "failures": checked} if verify_sitemap else None,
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


def check_redirect_map(mapping, site, published, timeout, concurrency):
    """Check a reviewed two-column CSV. An empty target means the URL was retired."""
    with mapping.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not {"legacy", "target"}.issubset(reader.fieldnames or []):
            raise ValueError("Redirect CSV requires legacy and target columns")
        rows = [(row["legacy"].strip(), row["target"].strip()) for row in reader]
    if not rows or len(dict(rows)) != len(rows):
        raise ValueError("Supply a nonempty redirect CSV with unique legacy paths")
    for source, target in rows:
        for path in filter(None, (source, target)):
            if not path.startswith("/") or path.startswith("//") or urlsplit(path).fragment or "\\" in path:
                raise ValueError("Redirect CSV paths must be site-relative without fragments")
        if not source or (target and public_path(target, site, site) != target):
            raise ValueError("Supply a source path and a canonical target or empty target")

    def check(pair):
        source, target = pair
        status, headers, _, error = request(site + source, timeout, HTML_LIMIT)
        entry = {"source": source, "target": target, "status": status}
        if error:
            entry["issue"] = error
        elif not target:
            if status not in (404, 410):
                entry["issue"] = "retired-url-still-resolves"
        else:
            destination = urljoin(site + source, headers.get("Location", ""))
            if status not in (301, 308) or destination not in {site + target, published + target}:
                entry.update(issue="incorrect-permanent-redirect", location=destination)
            else:
                row, _ = crawl_page(site, published, target, timeout)
                if row["status"] != 200 or row["issues"] or row.get("canonicals") != [published + target]:
                    entry.update(issue="invalid-final-page", final=row)
        return entry
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        failures = [row for row in pool.map(check, rows) if "issue" in row]
    return {"checked": len(rows), "failures": failures}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="http://localhost:5511")
    parser.add_argument("--canonical-origin", help="Published canonical/sitemap origin for a local preview")
    parser.add_argument("--pages", type=int, default=120)
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--timeout", type=int, default=15)
    parser.add_argument("--output", type=Path, help="JSON report path (default: stdout)")
    parser.add_argument("--compare", type=Path, help="Compare with a previous JSON crawl of the same published site")
    parser.add_argument("--legacy-baseline", action="store_true", help="Crawl the former three-locale site")
    parser.add_argument("--verify-sitemap", action="store_true", help="Request every sitemap entry, regardless of the discovery cap")
    parser.add_argument("--verify-links", action="store_true", help="Require direct HTML link discovery of the full sitemap with no redirects or page issues")
    parser.add_argument("--staging", action="store_true", help="Expect noindex on every verified sitemap page")
    parser.add_argument("--redirect-map", type=Path, help="CSV of legacy,target paths; leave target empty for a retired URL")
    args = parser.parse_args()
    if not (3 <= args.pages <= 50000 and 1 <= args.concurrency <= 8 and 1 <= args.timeout <= 120):
        parser.error("Use 3–50000 pages, 1–8 workers and 1–120 seconds per request")
    try:
        for value in filter(None, (args.origin, args.canonical_origin)):
            if urlsplit(value).path not in ("", "/") or urlsplit(value).query or urlsplit(value).fragment:
                raise ValueError("Pass an origin without a path, query or fragment")
        site, published = origin(args.origin), origin(args.canonical_origin or args.origin)
        report = crawl(site, published, args.pages, args.concurrency, args.timeout, args.legacy_baseline,
                       args.verify_sitemap, args.staging)
        if args.redirect_map:
            report["redirectVerification"] = check_redirect_map(args.redirect_map, site, published, args.timeout, args.concurrency)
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
    if args.verify_sitemap and (not report["summary"]["sitemapListed"] or report["sitemapIssues"] or report["sitemapVerification"]["failures"]):
        raise SystemExit(1)
    if args.verify_links:
        summary = report["summary"]
        if (not summary["sitemapListed"] or not summary["sitemapReadComplete"] or summary["queuedUnfetched"]
                or summary["sitemapUndiscovered"] or summary["redirects"] or summary["urlsWithIssues"]):
            raise SystemExit(1)
    if args.redirect_map and report["redirectVerification"]["failures"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
