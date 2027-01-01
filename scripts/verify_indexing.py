"""Read only. Check anonymous HTML visits, including the first HTTP response."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import argparse
from html.parser import HTMLParser
import json
import re
import time
from urllib.parse import urljoin, urlsplit

import crawl_seo as qa

SITE = "https://24kariv.com"


class JsonLd(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ld = False
        self.items = []

    def handle_starttag(self, tag, attrs):
        self.ld = tag == "script" and dict(attrs).get("type") == "application/ld+json"

    def handle_data(self, value):
        if not self.ld:
            return
        try:
            data = json.loads(value)
            self.items.extend(data if isinstance(data, list) else [data])
        except ValueError:
            self.items.append(None)

    def handle_endtag(self, tag):
        if tag == "script":
            self.ld = False


def probe(path):
    statuses = []
    for attempt in range(3):
        code, headers, body, error = qa.request(SITE + path, 18, qa.HTML_LIMIT)
        statuses.append(code)
        if code and code < 500:
            break
        time.sleep(attempt + 1)
    flags = []
    offer = ''
    if error or code != 200:
        host = urlsplit(headers.get("Location", "")).hostname or ''
        flags.append("auth_redirect" if host.endswith(".clerk.accounts.dev") else "HTTP")
    elif headers.get_content_type() != 'text/html':
        flags.append("wrong_type")
    else:
        content = body.decode("utf-8", "replace")
        page = qa.Page()
        page.feed(content)
        values = page.robots + headers.get_all('X-Robots-Tag', [])
        if re.search(r'\b(?:noindex|none)\b', ' '.join(values), re.I):
            flags.append('noindex')
        base = urljoin(SITE + path, page.base or "")
        if [qa.absolute_canonical(base, href) for href in page.canonicals] != [SITE + path]:
            flags.append('canonical')
        if not page.language.lower().startswith(qa.language_of(path)):
            flags.append('language')
        if re.match(r'^/(?:(?:en|cs|es|fr)/)?product/', path):
            schema = JsonLd()
            schema.feed(content)
            entries = [i for i in schema.items if isinstance(i, dict) and i.get('@type') == 'Product']
            prices = [p.get('offers') for p in entries if isinstance(p.get('offers'), dict)]
            if not prices:
                offer = 'no_offer'
            elif len(prices) != 1 or not prices[0].get("price") or prices[0].get('priceCurrency') != 'EUR':
                flags.append('invalid_offer')
            else:
                offer = str(prices[0].get('availability', '')).split('/')[-1]
            if None in schema.items:
                flags.append('invalid_json')
    time.sleep(.24)
    return [path, statuses, flags, offer]


def main(wait):
    start = time.monotonic()
    while True:
        first = probe('/')
        print("Homepage", first)
        if not first[2]:
            break
        if time.monotonic() - start > wait:
            raise SystemExit('Homepage is not directly indexable.')
        time.sleep(12)
    for attempt in range(3):
        files, paths, issues = qa.sitemap(SITE, SITE, 20)
        if not issues and paths:
            break
        time.sleep(4)
    print('MAPS', files, len(paths), 'errors', len(issues))
    if issues or not {'/', '/shop'} <= paths or not any(p.startswith('/product/') for p in paths):
        print("Sitemap issues", issues[:10])
        raise SystemExit('Invalid or incomplete sitemap')
    if len(paths) > 1800 * len(qa.LOCALES):
        raise SystemExit('Review crawl size before running')
    counts, offers = Counter(), Counter()
    errors = retries = 0
    with ThreadPoolExecutor(max_workers=2) as workers:
        for record in workers.map(probe, sorted(paths)):
            path, status, flags, offer = record
            counts[status[-1]] += 1
            errors += bool(flags)
            retries += len(status) > 1
            if offer:
                offers[offer] += 1
            print('PAGE', json.dumps(record, separators=(',', ':')))
    print('TOTAL', len(paths), 'errors', errors, 'retried', retries, 'statuses', counts, 'offers', offers)
    if errors:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--wait', type=int, default=0)
    main(parser.parse_args().wait)
