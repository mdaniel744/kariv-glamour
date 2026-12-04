import { readFileSync } from 'node:fs';
import { mergeCatalogTranslations } from '../../src/lib/catalogTranslations.js';
import { verifiedApplications, resolveListingDealerId } from '../../src/lib/marketplaceDealers.js';
import { mapProduct } from '../../src/lib/supabaseData.js';
import { publicGermanListingDecision } from '../../src/lib/productIndexing.js';
import { withReviewedCatalogRelationship } from '../../src/lib/reviewedCatalogRelationships.js';
import { productSlug, slugify, isRouteSegment } from '../../src/lib/slug.js';
import { isSignedInPath, isServicePath, splitStorefrontPath } from '../../src/lib/publicRoutes.js';

const locales = ['de', 'en', 'cs'];
const byId = rows => Object.fromEntries(rows.map(row => [row.id, row]));
const csvCell = value => '"' + value.replaceAll('"', '""') + '"';
const increment = (counts, key) => { counts[key] = (counts[key] || 0) + 1; };
const productPath = slug => '/product/' + encodeURIComponent(slug);

function sitePath(input) {
  if (typeof input !== 'string' || !input.trim() || input.includes('\\') || input.includes('#') ||
      !(input.startsWith('/') && !input.startsWith('//') || /^https?:\/\//i.test(input))) throw Error('Invalid historical URL.');
  const parsed = new URL(input, 'https://24kariv.com');
  if (!['24kariv.com', 'www.24kariv.com'].includes(parsed.hostname) || parsed.username || parsed.password || parsed.port) {
    throw Error('Historical URLs must belong to 24kariv.com.');
  }
  return parsed.pathname + parsed.search;
}

export function createMigrationReports(data, historical = [], savedAliases = JSON.parse(readFileSync(
  new URL('../../src/data/product-url-aliases.json', import.meta.url), 'utf8',
))) {
  const verified = verifiedApplications(data.dealer_applications, data.store.owner_user_id);
  const brands = byId(data.brands), collections = byId(data.collections);
  const translations = data.translations.filter(t => t.entity_type === 'product');
  const translated = mergeCatalogTranslations('product', translations);
  const listings = new Map(), slugOwners = new Map(), urls = new Set();
  const verifiedDestinations = new Set(), reviewedTargets = new Map();
  const counts = { status: {}, seller: {}, disposition: {}, publicProducts: 0 };
  const own = (id, slug) => {
    if (!isRouteSegment(slug)) return;
    if (!slugOwners.has(slug)) slugOwners.set(slug, new Set());
    slugOwners.get(slug).add(id);
  };

  for (const row of data.products) {
    if (listings.has(row.id)) throw Error('Duplicate product identity in snapshot.');
    const product = mapProduct(withReviewedCatalogRelationship(row, brands, collections), brands, collections, translated);
    const dealerId = resolveListingDealerId(row);
    const seller = dealerId === data.store.owner_user_id ? 'house' : verified.has(dealerId) ? 'verified'
      : dealerId ? 'unverified' : [row.dealer_id, row.dealer_user_id].some(s => s?.trim()) ? 'conflicting_or_invalid' : 'unassigned';
    product.dealerName = verified.get(dealerId)?.company_name || '';
    const decision = publicGermanListingDecision(product);
    const ifActive = row.status === 'draft' && seller === 'verified' ? publicGermanListingDecision({ ...product, isPublished: true }) : decision;
    const disposition = decision.reason === null ? 'published'
      : row.status === 'draft' && seller === 'verified' ? (ifActive.reason ? 'dealer_draft_needs_content' : 'dealer_draft_ready_for_review')
      : row.status === 'draft' ? 'keep_private_draft' : row.status === 'active' ? 'exclude_active_listing' : 'keep_private';
    increment(counts.status, String(row.status ?? 'unset'));
    increment(counts.seller, seller);
    increment(counts.disposition, disposition);
    if (!decision.reason) counts.publicProducts++;
    const canonical = productSlug(product);
    const record = { id: row.id, status: row.status, seller, dealerId, disposition, exclusion: decision.reason,
      contentReview: ifActive.reason, sourceLocale: product.sourceLocale || null,
      localized: Object.fromEntries(locales.map(locale => [locale, {
        savedTitle: Boolean(product['productTitle_' + locale]?.trim()), savedDescription: Boolean(product['productDescription_' + locale]?.trim()),
      }])), canonical: !decision.reason ? productPath(canonical) : null };
    listings.set(row.id, record);
    for (const slug of [canonical, row.id, row.slug, row.slug_de, row.slug_en, row.slug_cs, product.slug_de, product.slug_en, product.slug_cs,
      slugify(row.name), ...locales.map(locale => slugify(product['productTitle_' + locale]))]) own(row.id, slug);
  }
  // Runtime excludes all otherwise-eligible rows sharing a canonical path.
  const canonicals = new Map();
  for (const record of listings.values()) {
    if (!record.canonical) continue;
    if (!canonicals.has(record.canonical)) canonicals.set(record.canonical, []);
    canonicals.get(record.canonical).push(record);
  }
  for (const group of canonicals.values()) {
    if (group.length < 2) continue;
    for (const record of group) {
      record.canonical = null;
      record.exclusion = 'ambiguous_canonical';
      record.disposition = 'exclude_active_listing';
      counts.publicProducts--;
      counts.disposition.published--;
      increment(counts.disposition, record.disposition);
    }
  }
  // Preserve explicit stored slug records including older field aliases that
  // may have lost a latest-wins merge. Apply the same collision test to all.
  for (const row of translations) if (row.field_name === 'slug' && listings.has(row.entity_id)) own(row.entity_id, row.value);
  for (const [slug, id] of Object.entries(savedAliases)) own(id, slug);
  for (const row of historical) {
    const path = sitePath(row.url);
    if (row.evidence === 'verified_destination') {
      if (splitStorefrontPath(path).legacy) throw Error('Expected unprefixed staging sitemap URLs.');
      verifiedDestinations.add(path);
      continue;
    }
    urls.add(path);
    if (row.target) {
      const target = sitePath(row.target);
      if (reviewedTargets.has(path) && reviewedTargets.get(path) !== target) throw Error('Historical URL has conflicting reviewed targets.');
      reviewedTargets.set(path, target);
    }
    if (!row.productId) continue;
    if (!listings.has(row.productId)) throw Error('Historical mapping refers to an unknown store product: ' + row.productId);
    const matched = /^\/product\/([^/?]+)$/.exec(splitStorefrontPath(path.split('?')[0]).path);
    if (!matched || !isRouteSegment(decodeURIComponent(matched[1]))) throw Error('Reviewed product UUID requires a product path.');
    own(row.productId, decodeURIComponent(matched[1]));
  }
  const aliases = Object.create(null);
  for (const [slug, ids] of slugOwners) {
    const path = productPath(slug);
    for (const locale of locales) urls.add('/' + locale + path);
    const [id] = ids;
    const listing = listings.get(id);
    if (ids.size === 1 && listing?.canonical && listing.canonical !== path) aliases[slug] = id;
  }
  const urlMap = [...urls].sort().map(legacy => {
    const [pathname, query] = legacy.split('?');
    const { path } = splitStorefrontPath(pathname);
    const product = /^\/product\/([^/]+)$/.exec(path);
    if (!product) {
      if (isSignedInPath(path) || isServicePath(path) || query) return { legacy, result: 'review', reason: 'utility_or_query' };
      const target = reviewedTargets.get(legacy) || path;
      if (verifiedDestinations.has(target)) return { legacy, result: legacy === target ? '200' : 'redirect', target };
      // Stored guides, legal content and custom pages may not have a German
      // equivalent. Validate the candidate before recording a redirect.
      return { legacy, result: 'review', candidate: target, reason: 'verify_german_equivalent' };
    }
    const owners = slugOwners.get(decodeURIComponent(product[1]));
    if (!owners) return { legacy, result: 'review', reason: 'unknown_identity' };
    if (owners.size !== 1) return { legacy, result: 'review', reason: 'ambiguous_slug', ids: [...owners].sort() };
    const [id] = owners;
    const item = listings.get(id);
    if (item?.exclusion === 'ambiguous_canonical') return { legacy, result: 'review', reason: 'ambiguous_destination', id };
    const target = item?.canonical;
    const canonicalOwners = target && slugOwners.get(decodeURIComponent(target.slice('/product/'.length)));
    if (canonicalOwners?.size > 1) return { legacy, result: 'review', reason: 'ambiguous_destination', ids: [...canonicalOwners].sort() };
    if (query) return { legacy, result: 'review', reason: 'query_parameters', id };
    return { legacy, result: !target ? '404' : path === target && pathname === path ? '200' : 'redirect', id, target: target || '' };
  });
  // Never export a historic alias pointing to a destination with disputed ownership.
  for (const [slug, id] of Object.entries(aliases)) {
    const canonical = listings.get(id).canonical;
    if (slugOwners.get(decodeURIComponent(canonical.slice('/product/'.length))).size !== 1) delete aliases[slug];
  }
  const redirects = 'legacy,target\n' + urlMap.filter(r => ['redirect', '404'].includes(r.result))
    .map(r => [r.legacy, r.target].map(csvCell).join(',') + '\n').join('');
  return { inventory: { counts, products: [...listings.values()] }, aliases, urlMap, redirects };
}
