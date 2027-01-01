from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from tempfile import TemporaryDirectory
from unittest.mock import patch
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from crawl_seo import check_redirect_map, compare, crawl, public_path, crawl_page
from check_merchant_landings import inspect_feed


PUBLIC = "https://catalogue.example"


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path
        self.server.requests.append(path)
        status, mime, location = 200, "text/html; charset=utf-8", None
        body = f'<link rel="canonical" href="{PUBLIC}{path}">'
        if path == "/fresh-visitor" and self.headers.get("Accept", "").startswith("text/html") and self.headers.get("Sec-Fetch-Dest") == "document" and not self.headers.get("Cookie"):
            status, location = 307, "https://auth.example/handshake?nonce=private-value"
        elif path == "/sitemap.xml":
            mime = "application/xml"
            body = f'<sitemapindex><sitemap><loc>{PUBLIC}/sitemap-pages.xml</loc></sitemap></sitemapindex>'
        elif path == "/sitemap-pages.xml":
            mime = "application/xml"
            listed = ["/en", "/en/shop", "/en/product/watch", "/en/excluded", "/en/only-in-map"]
            body = "<urlset>" + "".join(f"<url><loc>{PUBLIC}{p}</loc></url>" for p in listed) + "</urlset>"
        elif path == "/en":
            links = ["/en/shop", "/en/old", "/en/excluded", "/en/missing", "/en/loop",
                     "/en/admin", "/en/cart", "/en/shop?brand=Rolex", "//elsewhere.example/en"]
            body += "".join(f'<a href="{href}">Link</a>' for href in links)
            body += '<script>let a = \'<a href="/en/from-script">\'</script><template><a href="/en/template">x</a></template>'
        elif path == "/en/shop":
            body += '<a href="?page=2">Next</a>'
        elif path == "/en/shop?page=2":
            body += '<a href="/en/product/watch#photos">Watch</a>'
        elif path == "/en/old":
            status, location = 308, "/en/redirect-destination"
        elif path == "/en/redirect-destination":
            body = f'<link rel="canonical" href="{PUBLIC}/en/shop">'
        elif path == "/en/loop":
            status, location = 302, "/en/loop"
        elif path == "/en/excluded":
            body += '<meta name="robots" content="noindex,follow">'
        elif path == "/en/missing":
            status = 404
        elif path == "/de/old-watch":
            status, location = 308, "/product/watch"
        elif path == "/product/watch":
            body = f'<html lang="de"><link rel="canonical" href="{PUBLIC}/product/watch"></html>'
        elif path == "/":
            body = f'<html lang="de"><link rel="canonical" href="{PUBLIC}/"><a href="/en/missing">Old</a></html>'
        self.send_response(status)
        self.send_header("Content-Type", mime)
        if location:
            self.send_header("Location", location)
        self.end_headers()
        self.wfile.write(body.encode())


class CrawlTests(unittest.TestCase):
    def test_first_visit_catches_auth_redirect_without_logging_query(self):
        with ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
            server.requests = []
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                row, links = crawl_page(f"http://127.0.0.1:{server.server_port}", PUBLIC, "/fresh-visitor", 3)
                self.assertEqual(row["status"], 307)
                self.assertIn("redirect-outside-scope", row["issues"])
                self.assertNotIn("private-value", repr(row))
                self.assertEqual(links, [])
            finally:
                server.shutdown()
                thread.join()

    def test_merchant_sale_price_matches_canonical_dealer_offer(self):
        uid = "63d3138e-c8a9-43eb-b43d-7305292c86ed"
        path = "/product/testuhr"
        url = PUBLIC + path
        xml = f"""<rss xmlns:g="http://base.google.com/ns/1.0"><channel><language>de</language>
            <item><g:id>{uid}</g:id><g:link>{url}</g:link><g:canonical_link>{url}</g:canonical_link>
            <g:price>545.00 EUR</g:price><g:sale_price>499.00 EUR</g:sale_price>
            <g:availability>in_stock</g:availability></item></channel></rss>"""
        page = (f'<html lang="de"><link rel="canonical" href="{url}"><script type="application/ld+json">'
                '{"@type":"Product","url":"URL","offers":{"url":"URL","price":"499.00","priceCurrency":"EUR",'
                '"availability":"https://schema.org/InStock","seller":{"name":"Uhrenhaus","url":"SELLER"}}}'
                '</script>').replace('"URL"', '"' + url + '"').replace('SELLER', PUBLIC + '/dealer-profile/one')
        with patch("check_merchant_landings.request", return_value=(200, {}, page.encode(), None)):
            result = inspect_feed(xml, PUBLIC, PUBLIC, {path}, 3, 1)
            self.assertEqual(result["failures"], [])
            self.assertEqual(result["landingPagesChecked"], 1)
            wrong = inspect_feed(xml.replace("499.00", "500.00"), PUBLIC, PUBLIC, {path}, 3, 1)
            self.assertEqual(len(wrong["failures"]), 1)
            missing = inspect_feed(xml, PUBLIC, PUBLIC, set(), 3, 1)
            self.assertEqual(missing["landingPagesChecked"], 0)

    def test_scope_uses_origin_and_whole_segments(self):
        base = "http://localhost:5511/en"
        site = "http://localhost:5511"
        for bad in ("/en/portal/orders", "/en/auth/login", "/en/admin", "/en/%61dmin", "/en/shop?search=a",
                    "/en/shop?page=2&sort=x", "/en/shop?filter=x", "/de/sso-callback", "/api/x",
                    "http://localhost:5512/en", "//foreign.example/en", "/en/portal%2Forders"):
            self.assertIsNone(public_path(bad, base, site, legacy=True), bad)
        for good in ("/", "/cs/shop?page=2", "/de/cartier/tank", "/en/authentication", "/en"):
            self.assertEqual(public_path(good + "#details", base, site, legacy=True), good)
        for good in ("/", "/shop?page=2", "/product/watch", "/authentication", "/en", "/fr", "/cs/shop", "/es/product/watch"):
            self.assertEqual(public_path(good, base, site), good)
        for bad in ("/cz", "/de/cartier", "/EN", "/%63s/shop", "/admin", "/checkout", "/_next/x", "/shop?brand=Zenith"):
            self.assertIsNone(public_path(bad, base, site), bad)

    def test_http_crawl_distinguishes_pending_undiscovered_redirects_and_errors(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Fixture)
        server.requests = []
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        site = f"http://127.0.0.1:{server.server_port}"
        try:
            short = crawl(site, PUBLIC, 3, 3, 3, legacy=True)
            full = crawl(site, PUBLIC, 60, 3, 3, legacy=True)
            after = crawl(site, PUBLIC, 60, 3, 3, verify_sitemap=True)
            with TemporaryDirectory() as tmp:
                mapping = Path(tmp) / "redirects.csv"
                mapping.write_text("legacy,target\n/de/old-watch,/product/watch\n/en/missing,\n", encoding="utf-8")
                redirects = check_redirect_map(mapping, site, PUBLIC, 3, 2)
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
        self.assertTrue(short["summary"]["pageCapReachedWithPendingUrls"])
        self.assertEqual(short["summary"]["fetched"], 3)
        self.assertNotIn("/en/shop", short["sitemapUndiscoveredPaths"])
        self.assertIn("/en/shop", {r["path"] for r in short["unfetchedDiscoveries"]})
        self.assertEqual(full["sitemapIssues"], [])
        self.assertEqual(after["seeds"], ["/"])
        self.assertEqual(after["summary"]["sitemapListed"], 5)
        self.assertEqual(len(after["sitemapIssues"]), 0)
        self.assertNotIn("legacy-language-anchor", after["pages"][0]["issues"])
        self.assertIn("/en/only-in-map", server.requests)
        self.assertEqual(redirects, {"checked": 2, "failures": []})
        self.assertEqual(full["sitemapUndiscoveredPaths"], ["/en/only-in-map"])
        pages = {r["path"]: r for r in full["pages"]}
        self.assertEqual(pages["/en/product/watch"]["depth"], 3)
        self.assertEqual(pages["/en/redirect-destination"]["depth"], 1)
        self.assertIn("non-self-canonical", pages["/en/redirect-destination"]["issues"])
        self.assertIn("noindex-in-sitemap", pages["/en/excluded"]["issues"])
        self.assertIn("redirect-loop", pages["/en/loop"]["issues"])
        self.assertEqual(pages["/en/missing"]["status"], 404)
        delta = compare(short, full)
        self.assertFalse(delta["sameLimits"])
        self.assertEqual(delta["commonSitemapPaths"], 5)
        self.assertEqual(delta["newlyDiscoveredInCommonSitemap"], ["/en/product/watch"])
        for refused in ("/en/admin", "/en/cart", "/en/template", "/en/from-script", "/en/shop?brand=Rolex"):
            self.assertNotIn(refused, server.requests)


if __name__ == "__main__":
    unittest.main()
