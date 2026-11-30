# Comparing storefront crawls

Run these commands from the repository root with Python 3.9 or later. Start the storefront first. On Windows, `py -3` also works in place of `python`.

```sh
python scripts/crawl_seo.py --origin http://localhost:5511 --canonical-origin https://24kariv.com --pages 120 --concurrency 3 --output crawl-before.json
```

After changing the storefront, repeat the crawl with the same inventory, page cap and worker count.

```sh
python scripts/crawl_seo.py --origin http://localhost:5511 --canonical-origin https://24kariv.com --pages 120 --concurrency 3 --compare crawl-before.json --output crawl-after.json
```

For a production run, set `--origin https://24kariv.com`. On a preview, `--canonical-origin` tells the check which published URL to expect. It maps the published sitemap locations to paths on the preview. Every HTTP request still goes to the exact origin passed to `--origin`.

## Reading the report

| Field | Interpretation |
| --- | --- |
| `pages` | HTTP status, canonical targets, index directive, discovery source and click depth of each fetched path. The three locale homes start at depth zero. An anchor adds one click. An HTTP redirect retains the source depth. |
| `issues` on a page | Flags include HTTP errors, missing or multiple canonicals, non-self canonicals, blocked redirect destinations, redirect loops, and redirects or noindex pages in the sitemap. Review an intentional canonical against the page's indexing policy. |
| `sitemapUndiscoveredPaths` | Eligible URLs in the successfully read XML files that the crawl never encountered through public links or redirects. Use these as candidates for an internal-link review. |
| `unfetchedDiscoveries` | Paths that were discovered and queued before the cap was reached. Their HTTP status and canonical still need verification. |
| `sitemapIssues` | XML files that failed, invalid entries and out-of-scope locations. A failed child sitemap reduces the comparison set. |
| `comparison` | Changes in status, depth, issues and canonicals for paths fetched in both runs. Discovery changes use only URLs listed in both snapshots. `sameLimits` shows whether the run settings match. |

The crawler reads HTML anchors and same-origin redirects from `/cs`, `/de` and `/en`. It processes ordinary shop pagination such as `/en/shop?page=2`. It skips private and utility routes, fragments as separate pages, search and facet URLs, and links marked nofollow. Reading a sitemap never adds its listed pages to the crawl queue. The report records observations from server HTML. Client interactions, external backlinks, Googlebot activity and Google's index require separate measurement.

A capped crawl can miss a link that appears on a later page. Failed requests and unavailable sitemap files also limit coverage. Check those fields before interpreting a discovery change. For a broader comparison, raise `--pages` on both runs. The defaults are 120 pages, three concurrent HTML requests and a 15-second request timeout.

## Reproducing the fixture check

```sh
python -B -m unittest discover -s tests -p test_crawl_seo.py -v
```

The deterministic fixture has five sitemap URLs. With a three-page cap, the crawl fetched the three homepages and queued five discovered links. With a 60-page cap it fetched all 11 reachable fixture URLs, followed shop pagination to a product at depth three, recorded two redirect responses and one 404, and left one sitemap-only URL undiscovered. These figures describe the test fixture.

## Listing editorial coverage

Export the complete current Kariv inventory using the storefront's mapped product shape, before applying editorial copy. Include publication status, listing IDs, slugs, saved fields for all three languages, original attributes and ordered image data. A capped export, filtered shop response or older snapshot measures only that selection. Record the export time and compare its published count with the source inventory before claiming catalog-wide coverage.

```sh
node scripts/review-listing-evidence.mjs /path/to/mapped-catalog.json --coverage > editorial-coverage.json
```

Read `published`, `fullyReviewed` and the per-language counts first. The command exits with status 1 when there are no published records or any published listing lacks active reviewed copy in a locale. It excludes unpublished rows. The JSON report identifies the supplied input path and can be retained for comparisons.

| Field | Interpretation |
| --- | --- |
| `currentReview` | The published listing displays all five fields of its authored review in this language, including the buyer note. |
| `unreviewed` / `staleReview` | The listing lacks an authored review, or a previous review no longer appears in full for the supplied source. Ordinary metadata and factual fallbacks do not count as a review. |
| `reviewQueue` | IDs, slugs and affected locales for new or stale reviews. Recheck the current seller information and photographs for these listings. |
| `savedSeoPair` | The input has both an explicit SEO title and SEO description in that language. The primary product fields can supply English. |
| `sourceTitleAndCopy` / `sourceGaps` | Counts records with a saved local title and a nonempty summary or description. The gap list gives affected IDs, slugs, locales and missing fields. This checks text presence only. |

The original release check still validates every authored review against an export. Use its fingerprint mode after reviewing changed source records.

```sh
node scripts/review-listing-evidence.mjs /path/to/mapped-catalog.json
node scripts/review-listing-evidence.mjs /path/to/mapped-catalog.json --fingerprints REVIEWED_PRODUCT_ID
```
