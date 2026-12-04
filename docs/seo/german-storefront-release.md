# German storefront migration

Run the cutover for Kariv store `7efd71bc-0287-4f40-8a2f-1de330c49522` in project `wizrktgdocaemfkzlkxp`. The storefront and ECOM share the catalogue. Schedule their releases together and record both deployed Git SHAs, the current feed URL and the date of the last successful Merchant Center fetch.

## 1. Capture the baseline

Use an access-controlled directory outside the checkout and a PostgreSQL login with read access to the complete Kariv catalogue. Configure the session through the standard libpq environment or a private service/password file. For a remote connection, use the certificate and TLS settings for the project. Keep credentials out of shell history, command arguments, Git and support messages.

Run before changing production routes. The crawler records every child sitemap and individual listed URL independently of its HTML crawl budget. An incomplete sitemap crawl cannot be used as a complete historical inventory.

```sh
python scripts/crawl_seo.py --origin https://24kariv.com --legacy-baseline --output /secure/kariv/legacy.json
node scripts/kariv-migration-archive.mjs export /secure/kariv/pre-cutover --crawl /secure/kariv/legacy.json
node scripts/kariv-migration-archive.mjs verify /secure/kariv/pre-cutover
```

Export Search Console pages, indexing reasons, Google-selected canonicals, submitted sitemaps, clicks and impressions by prefix. Preserve the range, property and export time. From Merchant Center, save the DE product-source settings, last fetch, distinct offer IDs, item statuses and disapproval reasons. Include URLs with historical clicks and links that are absent from current sitemaps. A supplied history file can contain paths and explicitly reviewed UUID matches.

```json
[
  "/en/about",
  {"url":"/cs/product/historicky-nazev","productId":"00000000-0000-0000-0000-000000000001"},
  {"url":"/en/legal/old-name","target":"/legal/german-name"}
]
```

These example identifiers and paths must be replaced with observed records. Supply the file with `--history /secure/kariv/history.json`. When exporting a second time, give the command a new output directory.

## 2. Verify the archive and classify inventory

The exporter uses one repeatable-read, read-only transaction, checks database counts for each table and refuses a partial RLS-filtered snapshot. A complete export finishes with a manifest and SHA-256 checksums. Copy the directory to encrypted storage. Use a private parent directory with restricted OS permissions, especially on Windows. Verify the copy independently and store the manifest digest separately.

| File | Use |
| --- | --- |
| `catalog.ndjson` | Raw product and CMS records, original translations, human/machine attribution where recorded, media references, image descriptions and reduced dealer-approval evidence |
| `inventory.json` | Current status, independent-dealer approval, language coverage, public UUIDs and each listing’s first exclusion reason |
| `historical-urls.json` | Source entries from crawls and supplied historical records |
| `url-map.json` | Resolved product UUIDs, redirects, private listings, disputed identities and static/CMS candidates requiring verification |
| `product-url-aliases.json` | Unique historical slug-to-UUID mappings for eligible listings |
| `redirects.csv` | Known old paths and expected destinations for the HTTP acceptance check. An empty destination expects 404 or 410 |

Recover a sample containing manual Czech or English edits, a private draft, media references and a German translation. The command verifies the archive before reconstructing each sample as a private JSON file.

```sh
node scripts/kariv-migration-archive.mjs sample /secure/kariv/pre-cutover PRODUCT_UUID /secure/kariv/restored-product.json
```

Compare IDs, titles, original rich text, human corrections, image order, attributes, field names and timestamps against a read-only database query for the same UUID. Rehearse full recovery with the platform’s database backup in an isolated Supabase project. Keep the old storefront and ECOM Git revisions, including code-based translations and editorial content. The catalogue export stores image URLs and metadata. Retain backups of the underlying storage objects and separately licensed externally hosted originals. Orders, payments, enquiries, private dealer identity documents and shared tenants' rows are outside this catalogue export.

Keep verified-dealer drafts with complete German content in editorial review. Incomplete dealer drafts retain their exclusion reason for the author. House, unassigned, disputed and unapproved listings stay private. The tooling never publishes, archives or deletes a database row. A draft flag alone carries no information about whether an item should be erased.

## 3. Validate aliases, policy and publication on staging

Build the German-only storefront and DE/de/EUR feed against the same catalogue snapshot. Set `KARIV_NOINDEX=1` both during the Next.js build and in the running staging process. This covers prerendered and dynamic pages. Crawl the protected staging origin using the production canonical hostname.

```sh
python scripts/crawl_seo.py --origin https://STAGING_HOST --canonical-origin https://24kariv.com --verify-sitemap --staging --output /secure/kariv/staging.json
node scripts/kariv-migration-archive.mjs export /secure/kariv/mapped --crawl /secure/kariv/legacy.json --staging-crawl /secure/kariv/staging.json --history /secure/kariv/history.json
```

Review the proposed alias JSON against the previously deployed map and retain any still-valid historical identities. Install the reviewed file as `src/data/product-url-aliases.json`, rebuild staging and verify every known redirect. Only that small runtime map belongs in the storefront checkout. Review unknown, translated or conflicting URLs in `url-map.json` using the original immutable record, historical traffic and corresponding German content. For a static/CMS destination, the map exporter requires the German target to appear in the verified staging sitemap. Test legitimate non-sitemap equivalents separately.

```sh
python scripts/crawl_seo.py --origin https://STAGING_HOST --canonical-origin https://24kariv.com --staging --verify-sitemap --redirect-map /secure/kariv/mapped/redirects.csv --output /secure/kariv/acceptance.json
python scripts/check_merchant_landings.py --origin https://STAGING_HOST --xml /secure/kariv/merchant-de.xml
```

Deploy guarded admin/dealer reads and the server-only historical alias lookup before tightening database policies. Inspect `pg_policies`, table ACLs and `pg_class.relrowsecurity` for `public.products` and `public.translations` on the target project. Check for accessible views/RPCs that read with their owner's privileges. With the platform owner, apply `supabase/migrations/20261204090000_protect_kariv_drafts.sql` on staging first. Its restrictive SELECT policies allow Kariv product rows only when active and assigned unambiguously to a currently approved, named, independent dealer. Missing store ownership and ambiguous reviews fail closed. Anon and authenticated roles can read only German product translations of those rows. Historical slugs, titles and editorial proof remain available to the scoped server-side readers. The migration stops if either shared table lacks RLS or neither dealer column exists. The helper's dedicated schema must stay outside PostgREST’s exposed schemas. Other tenants retain their existing policies.

For an isolated PostgreSQL rehearsal, run `node tests/kariv-publication-postgres.mjs` with an optional local PGlite module path. It uses an in-memory database with synthetic fixtures.

The application evaluates German content quality, essential facts, images and channel-specific offer eligibility. Raw eligible-dealer product rows still contain the seller’s original base fields, which may be in English. Other CMS entities retain their existing database access policies. Check the public German HTML/JSON and XML through their normal endpoints; querying raw products measures the database access boundary.

| Actor | Expected draft access |
| --- | --- |
| Anonymous visitor or signed-in buyer | No direct product/translation rows or public PDP, related result, dealer card, sitemap or feed item |
| Assigned dealer using the portal | Reads and edits the dealer’s own draft and saved translations |
| Another dealer | Cannot read, edit or delete that draft by known UUID |
| Kariv administrator | Reads and edits Kariv drafts through guarded server actions |
| Another store | Its existing catalogue and translation access remain intact |

Use an actual export of the ECOM DE feed for the landing check. It verifies every submitted product link against the German sitemap and checks the landing page’s canonical and structured offer for EUR price, in-stock availability and seller against the XML. On staging, warm an active listing’s PDP, search, brand/collection, dealer, related grid, sitemap and XML. Move the item to draft in ECOM and immediately repeat the reads through the public site and the origin. Its legacy and canonical PDPs should return a genuine missing response. Reverse the status and confirm every eligible surface returns. Revoke/reinstate dealer approval and repeat. Fetch with the same cache and CDN configuration used in production. Confirm checkout, payment, sign-in return paths, enquiries and dealer upload with test accounts.

## 4. Release and measure

Retain the legacy feed URL/configuration and both previous Git revisions. Configure approved DE shipping, destination and EUR currency in Merchant Center. Remove `KARIV_NOINDEX` from both the production build environment and the running process, rebuild, and publish the coordinated releases and tested policy on the confirmed project. At the public hostname, verify the root and eligible PDPs permit indexing, German HTML, one-hop legacy redirects, sitemap self-canonicals, absence of language variants, correct seller/availability/price in JSON-LD, stable offer IDs and actual XML fetch. Reconcile the distinct feed IDs to eligible store UUIDs and document each feed-specific stock, price or currency exclusion.

Submit the existing sitemap index to the same Search Console property. Record product, content and static sitemap counts separately. Compare the same date ranges by landing page and legacy prefix after recrawl. Monitor crawl errors, Google-selected canonicals, indexing exclusions, impressions/clicks and Merchant Center items and approvals. A smaller sitemap counts consolidated URLs. Indexing improvement and shopping approval require Google’s subsequent reports.

| Days after release | Measurements to record |
| --- | --- |
| 7 | Sitemap processing timestamps and fetch errors, redirect and missing-page checks, eligible vs submitted vs approved distinct offers |
| 14 | Recrawled legacy URL samples, Google-selected canonicals, new exclusions by reason, landing-price and availability mismatches |
| 30 | German indexed product/content pages, clicks, impressions, organic landing traffic and mobile field metrics against the same baseline window |
| 60 | Repeat the 30-day comparison by brand, dealer and page type. Review persistent duplicate or discovered-but-unindexed pages and aged disapprovals |
| 90 | Check sustained German visibility, shopping approvals and organic conversions. Retest remaining high-traffic legacy links and export the comparison |

## Local verification on 4 December 2026

Both applications passed their production builds. The storefront passed 467 automated tests and ECOM passed 146. The PostgreSQL policy check exercised access, archive and rollback on a disposable database.

| Check | Result on the local production builds |
| --- | --- |
| Static sitemap | 372 German URLs, previously 1,116 URLs in the three-language release |
| Discovery from the homepage | All 385 fixture sitemap URLs returned HTTP 200 with matching canonicals, and all were reachable within three clicks. No internal redirects or orphaned pages remained. |
| Brand structured data | Each of the 15 brand pages emitted one German collection page and its canonical breadcrumbs. |
| Listing lifecycle | One verified dealer watch moved from active to draft and back. Its canonical URL changed from 200 to 404 and back to 200. The XML feed went from one offer to zero and back to the same UUID. |
| Merchant landing page | The EUR price, stock status and URL matched the XML. The offer named the verified dealer. |

The 385-URL result uses controlled inventory. Record live inventory counts, the production alias map and Google's first successful feed fetch separately at cutover.

## Rollback

If store boundaries, orders, draft privacy, redirects or offer links fail verification, stop the rollout. Restore the preceding compatible storefront and ECOM releases and feed settings together. Keep the exported evidence and any intervening legitimate dealer edits. Revalidate the old routes and feed URL through the origin and CDN. When reverting the database policy is necessary, confirm the preceding draft protection with the platform owner before using `scripts/rollback-kariv-draft-policies.sql`. It removes the two policies and their dedicated private helper and schema. Test the complete access matrix again. Use a private restore, verified counts and reviewed per-record corrections to recover content. Retain historical redirects for at least a year and longer for links still receiving traffic.
