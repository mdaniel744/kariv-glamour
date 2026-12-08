import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { selectHomeCards } from '../src/lib/shopCardProduct.js';
import * as slugHelpers from '../src/lib/slug.js';
import * as relatedProducts from '../src/lib/relatedProducts.js';
import { resolveProductLocale } from '../src/lib/supabaseData.js';
import { withReviewedCardTitle } from '../src/lib/listingEditorial.js';

const source = readFileSync(new URL('../src/lib/base44Server.js', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  fileName: 'base44Server.js',
});

function createFixture(initialProducts = [], {
  filter,
  lookup,
  get,
  projectCard = withReviewedCardTitle,
  mode = 'production',
  configured = true,
  verifiedDealers = async () => new Map(),
  maxCacheBytes = Number.POSITIVE_INFINITY,
} = {}) {
  let products = initialProducts;
  let now = 0;
  const stored = new Map();
  const filterCalls = [];
  const getCalls = [];
  const errors = [];
  const defaultFilter = (query, sort, limit, offset = 0) => {
    const rows = products.filter((product) => Object.entries(query).every(([field, value]) => product[field] === value));
    if (sort) {
      const descending = sort.startsWith('-');
      const field = descending ? sort.slice(1) : sort;
      rows.sort((a, b) => String(a[field] || '').localeCompare(String(b[field] || '')) * (descending ? -1 : 1));
    }
    return limit ? rows.slice(offset, offset + limit) : rows.slice(offset);
  };
  const imports = {
    'server-only': {},
    // Treat every helper call as a separate request so React's request-local
    // memoization cannot conceal accidental persistent caching of checkout.
    react: { cache: (callback) => callback },
    'next/cache': {
      unstable_cache: (callback, keyParts, { revalidate }) => async (...args) => {
        const key = JSON.stringify([keyParts, args]);
        const cached = stored.get(key);
        if (cached && cached.expiresAt > now) return cached.value;
        // Model Next's persistent cache boundary: retain successful values,
        // including null, but never retain a rejected database read.
        const value = await callback(...args);
        if (Buffer.byteLength(JSON.stringify(value)) > maxCacheBytes) {
          throw new Error(`cache value exceeded ${maxCacheBytes} bytes`);
        }
        stored.set(key, { value, expiresAt: now + revalidate * 1000 });
        return value;
      },
    },
    '@/actions/publicProducts': { findPublicProductBySlug: async slug => {
      if (lookup) return lookup(slug);
      return products.find(p => p.isPublished && [p.slug, p.slug_de, p.slug_cs, p.id].includes(slug)) || null;
    } },
    '@/lib/slug': slugHelpers,
    '@/lib/shopCardProduct': { selectHomeCards },
    '@/lib/relatedProducts': relatedProducts,
    '@/lib/listingEditorial': { withReviewedCardTitle: projectCard },
    '@/lib/supabaseData': {
      resolveProductLocale,
      STORE_ID: 'test-store',
      isCatalogDatabaseConfigured: configured,
      Products: {
        filter: async (...args) => {
          filterCalls.push(args);
          return filter ? filter(...args, defaultFilter) : defaultFilter(...args);
        },
        get: async (id) => {
          getCalls.push(id);
          return get ? get(id) : products.find((product) => product.id === id) || null;
        },
      },
      Brands: { filter: async () => [{ slug: 'rolex', brandName: 'Rolex' }] },
      Collections: { filter: async () => [] },
      LegalPages: {},
    },
    '@/lib/legalPageFallbacks': {},
    '@/lib/supabaseAdmin': {},
    '@/lib/orderIdentities': {},
    '@/lib/dealerReviewsData': {},
    '@/lib/marketplaceDealers': { loadVerifiedMarketplaceDealers: verifiedDealers },
  };
  const module = { exports: {} };
  compileFunction(outputText, ['require', 'module', 'exports', 'console', 'process'])((specifier) => {
    assert.ok(specifier in imports, `Unexpected dependency: ${specifier}`);
    return imports[specifier];
  }, module, module.exports, { error: (...args) => errors.push(args) }, { env: { NODE_ENV: mode } });
  return {
    ...module.exports,
    filterCalls, getCalls, errors,
    setProducts: (rows) => { products = rows; },
    advance: (milliseconds) => { now += milliseconds; },
  };
}

test('public dealer profiles distinguish an ineligible account from a failed verification lookup', async () => {
  const excluded = createFixture();
  assert.equal((await excluded.getDealerPageData('unverified')).profile, null);
  assert.equal(excluded.filterCalls.length, 0);
  const unavailable = createFixture([], { verifiedDealers: async () => { throw new Error('verification offline'); } });
  await assert.rejects(unavailable.getDealerPageData('dealer-id'), /verification offline/);
  assert.equal(unavailable.filterCalls.length, 0);
});

test('every public homepage section excludes draft listings even when they carry the matching flags', async () => {
  const flags = { isFeatured: true, isNewArrival: true, isCertifiedPreOwned: true };
  const catalog = createFixture([
    { id: 'draft', isPublished: false, ...flags },
    { id: 'broken-currency', isPublished: true, price: 1000, currency: 'invalid', ...flags },
    { id: 'unpriced', isPublished: true, price: null, currency: 'EUR', ...flags },
    { id: 'published', isPublished: true, price: 1000, currency: 'EUR', ...flags },
  ]);
  const sections = await catalog.getHomeFeaturedSections('en');
  for (const products of Object.values(sections)) {
    assert.deepEqual(products.map((product) => product.id), ['published']);
  }
});

if (process.env.KARIV_EDITORIAL_QA_RECORDS) {
  test('homepage cards show the reviewed language and fall back after the dealer edits their listing', async () => {
    const [source] = JSON.parse(readFileSync(process.env.KARIV_EDITORIAL_QA_RECORDS, 'utf8'));
    const product = { ...source, isFeatured: true, isNewArrival: true, isCertifiedPreOwned: true };
    const catalog = createFixture([product]);
    for (const locale of ['en', 'de', 'cs']) {
      const sections = await catalog.getHomeFeaturedSections(locale);
      for (const [card] of Object.values(sections)) {
        assert.ok(card.reviewedCardTitle[locale]);
        assert.deepEqual(Object.keys(card.reviewedCardTitle), [locale]);
        assert.equal(card.slug, slugHelpers.productSlug(product));
        assert.equal(card.price, product.price);
      }
    }
    catalog.setProducts([{ ...product, productDescription: 'Updated dealer description' }]);
    const { featured: [updated] } = await catalog.getHomeFeaturedSections('de');
    assert.equal(updated.reviewedCardTitle, undefined);
  });
}

const watch = {
  id: 'watch-1', slug: 'rolex-datejust', brand: 'Rolex', isPublished: true,
  productTitle: 'Rolex Datejust', productTitle_de: 'Rolex Datejust Uhr',
  productTitle_en: 'Rolex Datejust Watch', productDescription_de: 'Deutsche Beschreibung',
  productDescription_en: 'English description', price: 9000, created_date: '2026-01-01',
};

test('translated dashboard slugs resolve the same product as its original URL', async () => {
  const fixture = createFixture([{ ...watch, slug_de: 'rolex-uhr', slug_cs: 'rolex-hodinky' }]);
  assert.equal((await fixture.getProductBySlug('rolex-uhr')).id, watch.id);
  assert.equal((await fixture.getProductBySlug('rolex-hodinky')).id, watch.id);
});

test('public reads exclude drafts under their original and translated slugs', async () => {
  const fixture = createFixture([{ ...watch, isPublished: false, slug_de: 'private-watch' }]);
  assert.equal(await fixture.getProductBySlug(watch.slug), null);
  assert.equal(await fixture.getProductBySlug('private-watch'), null);
});

test('missing catalogue configuration cannot cache a false not-found response', async () => {
  const fixture = createFixture([], { configured: false });
  await assert.rejects(fixture.getProductBySlug(watch.slug), /configured catalogue/);
  assert.equal(fixture.filterCalls.length, 0);
});

test('an ECOM draft or price update is visible on the next product visit', async () => {
  const fixture = createFixture([watch]);
  assert.deepEqual(await fixture.getProductBySlug(watch.slug), watch);
  fixture.setProducts([{ ...watch, price: 9500 }]);
  assert.equal((await fixture.getProductBySlug(watch.slug)).price, 9500);
  fixture.setProducts([{ ...watch, isPublished: false }]);
  assert.equal(await fixture.getProductBySlug(watch.slug), null);
});

test('a temporary route lookup failure propagates and is retried', async () => {
  let calls = 0;
  const fixture = createFixture([watch], { lookup() {
    if (!calls++) throw new Error('temporary database failure');
    return watch;
  } });
  await assert.rejects(fixture.getProductBySlug(watch.slug), /temporary database failure/);
  assert.deepEqual(await fixture.getProductBySlug(watch.slug), watch);
  assert.equal(await fixture.getProductBySlug(''), null);
  assert.equal(calls, 2);
});

test('sitemap catalogue failures reject instead of publishing an empty product list', async () => {
  let fail = true;
  const fixture = createFixture([watch], {
    filter: (...args) => {
      if (fail) { fail = false; throw new Error('temporary sitemap database failure'); }
      return args.at(-1)(...args.slice(0, -1));
    },
  });
  await assert.rejects(fixture.getPublishedProducts(), /temporary sitemap database failure/);
  assert.deepEqual(await fixture.getPublishedProducts(), [watch]);
  assert.deepEqual(fixture.filterCalls[1], [{ isPublished: true }, '-updated_date', undefined, 0]);
});

test('a successfully loaded empty catalogue remains valid for the sitemap', async () => {
  const fixture = createFixture();
  assert.deepEqual(await fixture.getPublishedProducts(), []);
});

test('related products reuse the live brand catalog and rank individual offers by reference, family, then brand', async () => {
  const unit = { ...watch, stockQuantity: 1, availability: 'In Stock', referenceNumber: '116400', collection: 'Milgauss', dialColor: 'Black', boxIncluded: false };
  const fixture = createFixture([
    unit,
    { ...unit, id: 'white', slug: 'white', dialColor: 'White', boxIncluded: 'Yes', papersIncluded: 'Yes', created_date: '2025-01-01' },
    { ...unit, id: 'black', slug: 'black', created_date: '2025-02-01' },
    { ...unit, id: 'family', slug: 'family', referenceNumber: '1019', created_date: '2026-03-01' },
    { ...unit, id: 'brand', slug: 'brand', referenceNumber: '16234', collection: 'Datejust', created_date: '2026-04-01' },
    { ...unit, id: 'draft', slug: 'draft', isPublished: false },
    { ...unit, id: 'reserved', slug: 'reserved', availability: 'Reserved' },
    { ...unit, id: 'empty', slug: 'empty', stockQuantity: 0 },
    { ...unit, id: 'omega', slug: 'omega', brand: 'Omega' },
    { ...unit, id: '../invalid-id', slug: '../invalid' },
    { ...unit, id: 'duplicate-url' },
  ]);
  await fixture.getBrandPageData('rolex', 'Rolex');
  const related = await fixture.getRelatedProducts(unit, 10);
  assert.deepEqual(related.map((product) => product.id), ['black', 'white', 'family', 'brand']);
  assert.deepEqual(related[1].comparisonFacts, [{ key: 'dialColor', value: 'White' }, { key: 'boxIncluded', value: true }]);
  assert.deepEqual(related[0].comparisonFacts, [{ key: 'dialColor', value: 'Black' }, { key: 'boxIncluded', value: false }]);
  assert.equal(related[2].comparisonFacts, undefined);
  const [first] = await fixture.getRelatedProducts(unit, 1);
  assert.equal(first.slug, 'black');
  assert.equal(first.comparisonFacts, undefined);
  assert.equal(fixture.filterCalls.length, 3);
  assert.deepEqual(fixture.filterCalls[0], [{ brand: 'Rolex', isPublished: true }, '-created_date']);
});

test('brand and related cards project reviewed titles before locale trimming and retain title-derived URLs', async () => {
  const origin = { ...watch, slug: '', stockQuantity: 1, availability: 'In Stock' };
  const fixture = createFixture([origin], { projectCard(product, locale) {
    assert.equal(product.productTitle, watch.productTitle);
    assert.equal(product.productDescription_de, watch.productDescription_de);
    return { ...product, reviewedCardTitle: { [locale]: 'Geprüfter Angebotstitel' } };
  } });
  const { products: [card] } = await fixture.getBrandPageData('rolex', 'Rolex', 'de');
  assert.equal(card.reviewedCardTitle.de, 'Geprüfter Angebotstitel');
  assert.equal(card.productTitle, watch.productTitle_de);
  assert.equal(card.productDescription_de, undefined);
  assert.equal(card.slug, slugHelpers.productSlug(origin));
  assert.equal(card.price, watch.price);
  const related = await fixture.getRelatedProducts({ ...origin, id: 'another', slug: 'another' }, 4, 'de');
  assert.deepEqual(related, [card]);
  assert.equal(fixture.filterCalls.length, 2);
});

test('development brand reads bypass the 2 MB persistent-cache limit without losing product data', async () => {
  const largeWatch = {
    ...watch,
    productDescription: 'x'.repeat(2_100_000),
    productImages: ['front.jpg', 'side.jpg', 'clasp.jpg'],
  };
  const fixture = createFixture([largeWatch], { mode: 'development', maxCacheBytes: 2_000_000 });

  const first = await fixture.getBrandPageData('rolex', 'Rolex');
  assert.deepEqual(first.products, [largeWatch]);

  const updatedWatch = { ...largeWatch, price: 9500 };
  fixture.setProducts([updatedWatch]);
  const second = await fixture.getBrandPageData('rolex', 'Rolex');
  assert.deepEqual(second.products, [updatedWatch]);
  assert.equal(fixture.filterCalls.length, 2);
  assert.deepEqual(fixture.errors, []);
});

test('production brand reads reflect external price changes and preserve gallery data', async () => {
  const translatedWatch = {
    ...watch,
    productImages: ['front.jpg', 'side.jpg', 'clasp.jpg'],
  };
  const fixture = createFixture([translatedWatch]);

  assert.deepEqual((await fixture.getBrandPageData('rolex', 'Rolex')).products, [translatedWatch]);
  fixture.setProducts([{ ...translatedWatch, price: 9500 }]);
  assert.deepEqual((await fixture.getBrandPageData('rolex', 'Rolex')).products, [{ ...translatedWatch, price: 9500 }]);
  assert.equal(fixture.filterCalls.length, 2);
});

test('checkout product-by-id reads stay fresh across requests after a product-page visit', async () => {
  const fixture = createFixture([watch]);
  await fixture.getProductBySlug(watch.slug);
  assert.equal((await fixture.getProductById(watch.id)).price, 9000);
  fixture.setProducts([{ ...watch, price: 9500, stockQuantity: 0 }]);
  const refreshed = await fixture.getProductById(watch.id);
  assert.equal(refreshed.price, 9500);
  assert.equal(refreshed.stockQuantity, 0);
  assert.deepEqual(fixture.getCalls, [watch.id, watch.id]);
  assert.equal(fixture.filterCalls.length, 0);
});
