from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from crawl_seo import compare, crawl, public_path


PUBLIC = "https://catalogue.example"


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path
        self.server.requests.append(path)
        status, mime, location = 200, "text/html; charset=utf-8", None
        body = f'<link rel="canonical" href="{PUBLIC}{path}">'
        if path == "/sitemap.xml":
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
        self.send_response(status)
        self.send_header("Content-Type", mime)
        if location:
            self.send_header("Location", location)
        self.end_headers()
        self.wfile.write(body.encode())


class CrawlTests(unittest.TestCase):
    def test_scope_uses_origin_and_whole_segments(self):
        base = "http://localhost:5511/en"
        site = "http://localhost:5511"
        for bad in ("/en/portal/orders", "/en/auth/login", "/en/admin", "/en/%61dmin", "/en/shop?search=a",
                    "/en/shop?page=2&sort=x", "/en/shop?filter=x", "/de/sso-callback", "/api/x",
                    "http://localhost:5512/en", "//foreign.example/en", "/en/portal%2Forders"):
            self.assertIsNone(public_path(bad, base, site), bad)
        for good in ("/", "/cs/shop?page=2", "/de/cartier/tank", "/en/authentication", "/en"):
            self.assertEqual(public_path(good + "#details", base, site), good)

    def test_http_crawl_distinguishes_pending_undiscovered_redirects_and_errors(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Fixture)
        server.requests = []
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        site = f"http://127.0.0.1:{server.server_port}"
        try:
            short = crawl(site, PUBLIC, 3, 3, 3)
            full = crawl(site, PUBLIC, 60, 3, 3)
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
        self.assertTrue(short["summary"]["pageCapReachedWithPendingUrls"])
        self.assertEqual(short["summary"]["fetched"], 3)
        self.assertNotIn("/en/shop", short["sitemapUndiscoveredPaths"])
        self.assertIn("/en/shop", {r["path"] for r in short["unfetchedDiscoveries"]})
        self.assertEqual(full["sitemapIssues"], [])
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
        for refused in ("/en/admin", "/en/cart", "/en/template", "/en/from-script", "/en/shop?brand=Rolex", "/en/only-in-map"):
            self.assertNotIn(refused, server.requests)


if __name__ == "__main__":
    unittest.main()
