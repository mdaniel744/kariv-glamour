import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { createPublicReferenceLoader, loadFilteredCatalogRows } from '../src/lib/catalogQueries.js';
import { searchShopProducts } from '../src/lib/shopSearch.js';

// Run the actual data adapter against an in-memory HTTP endpoint. No live
// database credentials or requests are used by these tests.
// Next replaces its server-only marker at build time. This Node test runs the
// actual server action with a fixture service key and an in-memory HTTP endpoint.
register('data:text/javascript,' + encodeURIComponent(`export function resolve(specifier, context, next) {
  return specifier === 'server-only' ? { url: 'data:text/javascript,export {}', shortCircuit: true } : next(specifier, context);
}`), import.meta.url);
const envNames = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_STORE_ID', 'SUPABASE_SERVICE_ROLE_KEY'];
const previousEnv = envNames.map((name) => process.env[name]);
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://catalog.test';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'catalog-test-anon-key';
process.env.NEXT_PUBLIC_STORE_ID = 'kariv';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'catalog-test-server-key';
const { Products, Brands, Collections } = await import('../src/lib/supabaseData.js');
await import('../src/actions/publicCatalogDealers.js');
envNames.forEach((name, index) => {
  if (previousEnv[index] === undefined) delete process.env[name];
  else process.env[name] = previousEnv[index];
});

const fixtures = {
  stores: [{ id: 'kariv', owner_user_id: 'house' }],
  dealer_applications: [{ id: 'application1', store_id: 'kariv', dealer_user_id: 'dealer1', status: 'approved', company_name: 'Dealer One', created_at: '2026-01-01' }],
  brands: [
    { id: 'rolex', store_id: 'kariv', slug: 'rolex', name: 'Rolex' },
    { id: 'omega', store_id: 'kariv', slug: 'omega', name: 'Omega' },
    { id: 'other-rolex', store_id: 'other', slug: 'rolex', name: 'Rolex' },
  ],
  collections: [
    { id: 'daytona', store_id: 'kariv', brand_id: 'rolex', slug: 'daytona', name: 'Daytona' },
    { id: 'datejust', store_id: 'kariv', brand_id: 'rolex', slug: 'datejust', name: 'Datejust' },
    { id: 'speedmaster', store_id: 'kariv', brand_id: 'omega', slug: 'speedmaster', name: 'Speedmaster' },
  ],
  products: [
    { id: 'p1', store_id: 'kariv', name: 'Daytona', slug: 'daytona-steel', brand_id: 'rolex', collection_id: 'daytona', status: 'active', created_at: '2026-01-01', price: 100 },
    { id: 'p2', store_id: 'kariv', name: 'Speedmaster', slug: 'speedmaster', brand_id: 'omega', collection_id: 'speedmaster', status: 'active', created_at: '2026-01-02', price: 200 },
    { id: 'p3', store_id: 'kariv', name: 'Vintage Daytona', brand_id: 'rolex', attributes: { Collection: 'Daytona' }, status: 'active', created_at: '2026-01-03', price: 300 },
    { id: 'p4', store_id: 'kariv', name: 'Draft Daytona', brand_id: 'rolex', collection_id: 'daytona', status: 'draft', created_at: '2026-01-04' },
    { id: 'p5', store_id: 'other', name: 'Other store watch', brand_id: 'rolex', collection_id: 'daytona', status: 'active' },
    { id: 'p6', store_id: 'kariv', name: 'Datejust', brand_id: 'rolex', collection_id: 'datejust', attributes: { Collection: 'Daytona' }, status: 'active', created_at: '2026-01-06' },
  ],
  translations: [
    { entity_type: 'product', entity_id: 'p1', field_name: 'productTitle', locale: 'de', value: 'Daytona Deutsch' },
    { entity_type: 'product', entity_id: 'p2', field_name: 'productTitle', locale: 'de', value: 'Speedmaster Deutsch' },
    { entity_type: 'product', entity_id: 'p3', field_name: 'name', locale: 'de', value: 'Vintage Daytona Deutsch' },
    { entity_type: 'product', entity_id: 'p3', field_name: 'description', locale: 'de', value: 'Produktbeschreibung' },
    { entity_type: 'product', entity_id: 'p3', field_name: 'short_description', locale: 'de', value: 'Kurzbeschreibung' },
    { entity_type: 'brand', entity_id: 'rolex', field_name: 'name', locale: 'de', value: 'Rolex Deutsch' },
    { entity_type: 'brand', entity_id: 'rolex', field_name: 'disclaimer', locale: 'de', value: 'Markenhinweis' },
    { entity_type: 'collection', entity_id: 'daytona', field_name: 'name', locale: 'de', value: 'Daytona Kollektion' },
  ],
};
fixtures.translations = fixtures.translations.map((row) => ({ store_id: 'kariv', ...row }));
fixtures.products = fixtures.products.map((row) => ({ dealer_id: 'dealer1', ...row }));

function splitExpressions(value) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let quoted = false;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '"' && value[i - 1] !== '\\') quoted = !quoted;
    if (quoted) continue;
    if (value[i] === '(') depth++;
    if (value[i] === ')') depth--;
    if (value[i] === ',' && depth === 0) {
      parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

function matches(row, field, expression) {
  const [column, attribute] = field.split('->>');
  const value = attribute ? row[column]?.[attribute] : row[column];
  const dot = expression.indexOf('.');
  const op = expression.slice(0, dot);
  const operand = expression.slice(dot + 1);
  if (op === 'eq') return value != null && String(value) === operand;
  if (op === 'neq') return value != null && String(value) !== operand;
  if (op === 'is') return operand === 'null' ? value == null : String(value) === operand;
  if (op === 'in') {
    const allowed = splitExpressions(operand.slice(1, -1)).map((item) => item.startsWith('"') ? JSON.parse(item) : item);
    return allowed.includes(String(value));
  }
  throw new Error(`Unexpected test filter: ${expression}`);
}

function useFixtureEndpoint(t, { catalog = fixtures, rowLimit = 1000, omitCount = false, failProductOffset = null, emptyProductOffset = null, failTranslationOffset = null, emptyTranslationOffset = null, invalidate = true } = {}) {
  if (invalidate) Products.invalidate();
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://catalog.test', 'tests must never access a live service');
    const table = url.pathname.split('/').at(-1);
    requests.push({ table, params: url.searchParams });
    let rows = [...catalog[table]];
    for (const [field, expression] of url.searchParams) {
      if (['select', 'order', 'offset', 'limit'].includes(field)) continue;
      if (field === 'or') {
        rows = rows.filter((row) => splitExpressions(expression.slice(1, -1)).some((part) => {
          const dot = part.indexOf('.');
          return matches(row, part.slice(0, dot), part.slice(dot + 1));
        }));
      } else {
        rows = rows.filter((row) => matches(row, field, expression));
      }
    }
    const order = url.searchParams.get('order');
    if (order) rows.sort((a, b) => {
      for (const entry of order.split(',')) {
        const [field, direction] = entry.split('.');
        const comparison = String(a[field] || '').localeCompare(String(b[field] || ''));
        if (comparison) return direction === 'desc' ? -comparison : comparison;
      }
      return 0;
    });
    const total = rows.length;
    const offset = Number(url.searchParams.get('offset') || 0);
    if (table === 'products' && offset === failProductOffset) {
      return new Response(JSON.stringify({ message: 'Catalogue page failed' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    if (table === 'translations' && offset === failTranslationOffset) {
      return new Response(JSON.stringify({ message: 'Translation page failed' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    const limit = Math.min(Number(url.searchParams.get('limit') || rowLimit), rowLimit);
    rows = rows.slice(offset, offset + limit);
    if (table === 'products' && offset === emptyProductOffset) rows = [];
    if (table === 'translations' && offset === emptyTranslationOffset) rows = [];
    return new Response(JSON.stringify(table === 'stores' ? rows[0] : rows), { headers: {
      'Content-Type': 'application/json', 'Content-Range': `${offset}-${offset + rows.length - 1}/${omitCount ? '*' : total}`,
    } });
  });
  return requests;
}

test('admin search receives titles past item 200 and opens only the selected full record', async (t) => {
  const productRows = Array.from({ length: 205 }, (_, index) => ({
    id: `watch-${index}`, name: `Watch ${index}`, store_id: 'kariv',
    description: 'Full listing text', created_at: new Date(Date.UTC(2026, 0, 205 - index)).toISOString(),
  }));
  const oldId = productRows.at(-1).id;
  const translations = ['name', 'description'].map((field_name) => ({
    store_id: 'kariv', entity_type: 'product', entity_id: oldId, locale: 'cs', field_name,
    value: field_name === 'name' ? 'Starší hodinky' : 'Český popis',
  }));
  const requests = useFixtureEndpoint(t, { catalog: { ...fixtures, products: productRows, translations }, rowLimit: 80 });
  const summaries = await Products.listEditorSummaries();
  assert.equal(summaries.length, 205);
  const old = summaries.at(-1);
  assert.equal(old.id, oldId);
  assert.equal(old.productTitle_cs, 'Starší hodinky');
  assert.equal(old.productDescription_cs, undefined);
  const listReads = requests.filter(({ table }) => table === 'products');
  assert.deepEqual(listReads.map(({ params }) => Number(params.get('offset'))), [0, 80, 160]);
  assert.ok(listReads.every(({ params }) => !/\*|description/i.test(params.get('select'))));
  assert.ok(requests.filter(({ table }) => table === 'translations').every(({ params }) => params.get('field_name') === 'in.(name,productTitle)'));
  requests.length = 0;
  const detail = await Products.get(oldId);
  assert.equal(detail.productDescription_cs, 'Český popis');
  assert.equal(detail.productDescription, 'Full listing text');
  assert.ok(requests.filter(({ table }) => table === 'products').every(({ params }) => params.get('id') === `eq.${oldId}`));
});

test('brand queries narrow products before translations and retain sorting/offset semantics', async (t) => {
  const requests = useFixtureEndpoint(t);
  const rows = await Products.filter({ brand: 'Rolex', isPublished: true }, '-created_date', 1, 1);
  assert.deepEqual(rows.map((row) => row.id), ['p3']);
  const products = requests.find((request) => request.table === 'products');
  assert.equal(products.params.get('brand_id'), 'in.(rolex)');
  assert.equal(products.params.get('status'), 'eq.active');
  const translations = requests.find((request) => request.table === 'translations');
  assert.equal(translations.params.get('entity_id'), 'in.(p1,p3,p6)');
  for (const request of requests) {
    assert.equal(request.params.get(request.table === 'stores' ? 'id' : 'store_id'), 'eq.kariv');
  }
});

test('product ID/slug reads request only that product and keep its translated fields', async (t) => {
  const requests = useFixtureEndpoint(t);
  const byId = await Products.get('p1');
  assert.equal(byId.brandSlug, 'rolex');
  assert.equal(byId.collectionSlug, 'daytona');
  assert.equal(byId.availability, 'Out of Stock', 'no quantity or sale status was recorded');
  assert.equal(byId.boxIncluded, null);
  assert.equal(byId.productTitle_de, 'Daytona Deutsch');
  assert.equal(requests.find((request) => request.table === 'products').params.get('id'), 'eq.p1');
  assert.equal(requests.find((request) => request.table === 'translations').params.get('entity_id'), 'in.(p1)');
  const bySlug = await Products.filter({ slug: 'speedmaster' });
  assert.deepEqual(bySlug.map((row) => row.id), ['p2']);
  assert.equal(requests.findLast((request) => request.table === 'products').params.get('slug'), 'eq.speedmaster');
});

test('product translation failures reject rather than caching untranslated noindex candidates', async (t) => {
  t.mock.method(console, 'error', () => {});
  useFixtureEndpoint(t, { failTranslationOffset: 0 });
  await assert.rejects(Products.get('p1'), { message: 'Translation page failed' });
  await assert.rejects(Products.filter({ slug: 'daytona-steel' }), { message: 'Translation page failed' });
  await assert.rejects(Products.listPublished(), { message: 'Translation page failed' });
  t.mock.restoreAll();
  useFixtureEndpoint(t, { invalidate: false });
  assert.equal((await Products.listPublished()).find(({ id }) => id === 'p1').productTitle_de, 'Daytona Deutsch');
});

test('genuinely absent translations remain distinct from a failed translation read', async (t) => {
  useFixtureEndpoint(t);
  const product = await Products.get('p6');
  assert.equal(product.productTitle, 'Datejust');
  assert.equal(product.productTitle_cs, undefined);
  assert.equal(product.productDescription_cs, undefined);
});

test('translation pagination does not drop saved fields when a smaller server cap omits the count', async (t) => {
  useFixtureEndpoint(t, { rowLimit: 1, omitCount: true });
  const product = await Products.get('p3');
  assert.equal(product.productTitle_de, 'Vintage Daytona Deutsch');
  assert.equal(product.productDescription_de, 'Produktbeschreibung');
  assert.equal(product.shortDescription_de, 'Kurzbeschreibung');
});

test('incomplete translation responses cannot masquerade as missing product translations', async (t) => {
  t.mock.method(console, 'error', () => {});
  useFixtureEndpoint(t, { rowLimit: 1, emptyTranslationOffset: 1 });
  await assert.rejects(Products.get('p3'), /translation response was incomplete/);
});

test('public reads require an unambiguous approved independent dealer before translation or UI pagination', async (t) => {
  const app = (dealer, status, at, store_id = 'kariv', company_name = dealer) => ({
    id: `${dealer}/${at}/${status}`, dealer_user_id: dealer, status, created_at: at, store_id, company_name,
  });
  const watch = (id, dealer_id, dealer_user_id, status = 'active') => ({
    id, dealer_id, dealer_user_id, status, store_id: 'kariv', slug: id, price: Number(id.slice(1)),
  });
  const catalog = {
    ...fixtures,
    dealer_applications: [
      app('house', 'approved', '2026-01-01'), app('pending', 'approved', '2026-01-01'), app('pending', 'pending', '2026-01-02'),
      app('foreign', 'approved', '2026-01-01', 'other'), app('tied', 'approved', '2026-01-01'), app('tied', 'rejected', '2026-01-01'),
      app('unknown', 'approved', '2026-01-01'), app('unknown', 'pending', null), app('blank', 'approved', '2026-01-01', 'kariv', ' '),
      app('dealer', 'rejected', '2026-01-01T00:00:00.000001Z'), app('dealer', 'approved', '2026-01-01T00:00:00.000002Z', 'kariv', 'Verified & Co.'),
    ],
    products: [
      watch('p0'), watch('p1', 'house'), watch('p2', 'dealer', 'foreign'), watch('p3', null, 'dealer'), watch('p4', 'tied'),
      watch('p5', 'pending'), watch('p6', 'unknown'), watch('p7', 'foreign'), watch('p8', 'blank'), watch('p9', 'dealer', 'dealer'),
      watch('p10', 'dealer', null, 'draft'),
    ],
  };
  const requests = useFixtureEndpoint(t, { catalog, rowLimit: 2 });
  const eligible = await Products.listPublished();
  assert.deepEqual(eligible.map((p) => [p.id, p.dealerId, p.dealerName]), [
    ['p3', 'dealer', 'Verified & Co.'], ['p9', 'dealer', 'Verified & Co.'],
  ]);
  const translationRequest = requests.find((request) => request.table === 'translations');
  assert.equal(translationRequest.params.get('entity_id'), 'in.(p3,p9)');
  const page = await Products.filter({ dealerId: 'dealer', isPublished: true }, 'price', 1, 1);
  assert.deepEqual(page.map((p) => p.id), ['p9']);
  assert.deepEqual(await Products.filter({ slug: 'p1', isPublished: true }), []);
  assert.equal((await Products.getForEditor('p1')).dealerId, 'house');
});

test('dealer verification failure rejects the read and is retried without caching an empty public catalogue', async (t) => {
  const catalog = { ...fixtures, stores: [{ id: 'kariv', owner_user_id: null }] };
  t.mock.method(console, 'error', () => {});
  useFixtureEndpoint(t, { catalog });
  await assert.rejects(Products.listPublished(), /verification is currently unavailable/);
  catalog.stores = fixtures.stores;
  assert.ok((await Products.listPublished()).length);
});

test('collection queries include legacy attribute-only watches but reject conflicting collection IDs', async (t) => {
  const requests = useFixtureEndpoint(t);
  const rows = await Products.filter({ brand: ['Rolex', 'Omega'], collection: 'Daytona', isPublished: true }, 'price');
  assert.deepEqual(rows.map((row) => row.id), ['p1', 'p3']);
  const params = requests.find((request) => request.table === 'products').params;
  assert.equal(params.get('brand_id'), 'in.(rolex,omega)');
  assert.match(params.get('or'), /collection_id\.in/);
  assert.match(params.get('or'), /attributes->>Collection\.in/);
});

test('brand and collection detail lookups are scoped before loading translations', async (t) => {
  const requests = useFixtureEndpoint(t);
  const brands = await Brands.filter({ slug: 'rolex' });
  assert.deepEqual(brands.map((row) => row.id), ['rolex']);
  const collections = await Collections.filter({ brand: 'Omega' });
  assert.deepEqual(collections.map((row) => row.id), ['speedmaster']);
  assert.equal(requests.find((request) => request.table === 'brands').params.get('slug'), 'eq.rolex');
  assert.equal(requests.find((request) => request.table === 'collections').params.get('brand_id'), 'in.(omega)');
});

test('unknown or empty brand selections do not fetch the product catalog', async (t) => {
  const requests = useFixtureEndpoint(t);
  assert.deepEqual(await Products.filter({ brand: 'Missing Brand' }), []);
  assert.deepEqual(await Products.filter({ brand: [] }), []);
  assert.equal(requests.filter((request) => request.table === 'products').length, 0);
  assert.equal(requests.filter((request) => request.table === 'translations').length, 0);
});

test('missing configuration remains an empty catalog', async () => {
  assert.deepEqual(await loadFilteredCatalogRows(null, 'kariv', 'products', { brand: 'Rolex' }), []);
});

test('public reference cache deduplicates in-flight reads and retries errors', async () => {
  let calls = 0;
  const load = createPublicReferenceLoader(async () => {
    calls++;
    return { rolex: { name: 'Rolex' } };
  });
  const [first, second] = await Promise.all([load(), load()]);
  assert.equal(first, second);
  assert.equal(await load(), first);
  assert.equal(calls, 1);
  let failures = 0;
  const retry = createPublicReferenceLoader(async () => {
    if (failures++ === 0) throw new Error('Temporary failure');
    return {};
  });
  await assert.rejects(retry, /Temporary failure/);
  assert.deepEqual(await retry(), {});
  assert.equal(failures, 2);
});

test('warm list caches never replace scoped brand, ID or slug queries', async (t) => {
  const requests = useFixtureEndpoint(t);
  await Products.list();
  await Products.list();
  assert.equal(requests.filter((request) => request.table === 'products').length, 1);
  const rolex = await Products.filter({ brand: 'Rolex', isPublished: true });
  const omega = await Products.filter({ brand: 'Omega', isPublished: true });
  assert.deepEqual(rolex.map((row) => row.id), ['p1', 'p3', 'p6']);
  assert.deepEqual(omega.map((row) => row.id), ['p2']);
  await Products.get('p1');
  const slugResult = await Products.filter({ slug: 'speedmaster' });
  assert.deepEqual(slugResult.map((row) => row.id), ['p2']);
  const productRequests = requests.filter((request) => request.table === 'products');
  assert.equal(productRequests.length, 5);
  assert.equal(productRequests[1].params.get('brand_id'), 'in.(rolex)');
  assert.equal(productRequests[2].params.get('brand_id'), 'in.(omega)');
  assert.equal(productRequests[3].params.get('id'), 'eq.p1');
  assert.equal(productRequests[4].params.get('slug'), 'eq.speedmaster');
});

test('product invalidation refreshes the public list immediately', async (t) => {
  useFixtureEndpoint(t);
  const originalPrice = fixtures.products[0].price;
  t.after(() => { fixtures.products[0].price = originalPrice; Products.invalidate(); });
  assert.equal((await Products.list()).find((row) => row.id === 'p1').price, originalPrice);
  fixtures.products[0].price = 999;
  assert.equal((await Products.list()).find((row) => row.id === 'p1').price, originalPrice);
  Products.invalidate();
  assert.equal((await Products.list()).find((row) => row.id === 'p1').price, 999);
});

test('reference edits invalidate names embedded in other cached catalog lists', async (t) => {
  useFixtureEndpoint(t);
  const originalBrand = fixtures.brands[0].name;
  const originalCollection = fixtures.collections[0].name;
  t.after(() => {
    fixtures.brands[0].name = originalBrand;
    fixtures.collections[0].name = originalCollection;
    Products.invalidate();
  });
  await Promise.all([Products.list(), Collections.list(), Brands.list()]);
  fixtures.brands[0].name = 'Rolex Updated';
  Brands.invalidate();
  assert.equal((await Products.list()).find((row) => row.id === 'p1').brand, 'Rolex Updated');
  assert.equal((await Collections.list()).find((row) => row.id === 'daytona').brand, 'Rolex Updated');
  fixtures.collections[0].name = 'Daytona Updated';
  Collections.invalidate();
  assert.equal((await Products.list()).find((row) => row.id === 'p1').collection, 'Daytona Updated');
  const matches = await Products.filter({ brand: 'Rolex Updated', collection: 'Daytona Updated', isPublished: true });
  assert.deepEqual(matches.map((row) => row.id), ['p1']);
});

test('raw dashboard translation fields still map to the public UI fields', async (t) => {
  useFixtureEndpoint(t);
  const product = await Products.get('p3');
  assert.equal(product.productTitle_de, 'Vintage Daytona Deutsch');
  assert.equal(product.productDescription_de, 'Produktbeschreibung');
  assert.equal(product.shortDescription_de, 'Kurzbeschreibung');
  const brand = await Brands.get('rolex');
  assert.equal(brand.brandName_de, 'Rolex Deutsch');
  assert.equal(brand.brandDisclaimer_de, 'Markenhinweis');
  const collection = await Collections.get('daytona');
  assert.equal(collection.collectionName_de, 'Daytona Kollektion');
});

test('invalidating an in-flight read cannot repopulate or clear the newer cache', async () => {
  const resolves = [];
  const load = createPublicReferenceLoader(() => new Promise((resolve) => resolves.push(resolve)));
  const oldRead = load();
  await Promise.resolve();
  load.invalidate();
  const freshRead = load();
  await Promise.resolve();
  assert.equal(resolves.length, 2, 'invalidation starts a fresh read immediately');
  resolves[0]('old');
  assert.equal(await oldRead, 'old');
  const sharedFreshRead = load();
  await Promise.resolve();
  assert.equal(resolves.length, 2, 'old completion must not discard the fresh in-flight request');
  resolves[1]('fresh');
  assert.equal(await freshRead, 'fresh');
  assert.equal(await sharedFreshRead, 'fresh');
  assert.equal(await load(), 'fresh', 'old result must not return to the cache');
});

test('the latest dashboard title and rich description win over older aliases in either return order', async (t) => {
  const previous = fixtures.translations;
  t.after(() => { fixtures.translations = previous; Products.invalidate(); });
  fixtures.translations = ['en', 'de'].flatMap((locale) => [
    { store_id: 'kariv', entity_type: 'product', entity_id: 'p1', field_name: 'name', locale, value: `Current ${locale} title`, updated_at: '2026-09-10T10:00:00Z' },
    { store_id: 'kariv', entity_type: 'product', entity_id: 'p1', field_name: 'productTitle', locale, value: 'Old untranslated title', updated_at: '2026-09-09T10:00:00Z' },
    { store_id: 'kariv', entity_type: 'product', entity_id: 'p1', field_name: 'description', locale, value: `<p>Current ${locale} description</p>`, updated_at: '2026-09-10T10:00:00Z' },
    { store_id: 'kariv', entity_type: 'product', entity_id: 'p1', field_name: 'productDescription', locale, value: 'Old untranslated description', updated_at: '2026-09-09T10:00:00Z' },
  ]);
  useFixtureEndpoint(t);
  const product = await Products.get('p1');
  for (const locale of ['en', 'de']) {
    assert.equal(product[`productTitle_${locale}`], `Current ${locale} title`);
    assert.equal(product[`productDescription_${locale}`], `<p>Current ${locale} description</p>`);
  }
  fixtures.translations.reverse();
  assert.deepEqual(await Products.get('p1'), product);
});

test('bulk catalog reads include all translations beyond a single response row limit', async (t) => {
  const oldProducts = fixtures.products;
  const oldTranslations = fixtures.translations;
  t.after(() => { fixtures.products = oldProducts; fixtures.translations = oldTranslations; Products.invalidate(); });
  fixtures.products = Array.from({ length: 220 }, (_, index) => ({
    id: `bulk-${index}`, store_id: 'kariv', name: `Base ${index}`, status: 'active', brand_id: 'rolex',
  }));
  fixtures.translations = fixtures.products.flatMap(({ id }) => ['en', 'de'].flatMap((locale) =>
    ['name', 'description', 'short_description'].map((field_name) => ({
      store_id: 'kariv', entity_type: 'product', entity_id: id, field_name, locale, value: `${id} ${field_name} ${locale}`,
    }))
  ));
  // 1,320 translation rows overall; also test a server cap smaller than
  // one requested page so pagination uses the response's actual row count.
  const requests = useFixtureEndpoint(t, { rowLimit: 250 });
  const products = await Products.list();
  assert.equal(products.length, 220);
  for (const product of products) for (const locale of ['de', 'en']) {
    assert.equal(product[`productTitle_${locale}`], `${product.id} name ${locale}`);
    assert.equal(product[`productDescription_${locale}`], `${product.id} description ${locale}`);
    assert.equal(product[`shortDescription_${locale}`], `${product.id} short_description ${locale}`);
  }
  const reads = requests.filter((request) => request.table === 'translations');
  assert.ok(reads.some((read) => read.params.get('offset') === '250'));
  assert.ok(reads.every((read) => read.params.get('entity_id').split(',').length <= 50));
});

test('translation reads never merge values from another store', async (t) => {
  const previous = fixtures.translations;
  t.after(() => { fixtures.translations = previous; Products.invalidate(); });
  fixtures.translations = [...previous, {
    store_id: 'other', entity_type: 'product', entity_id: 'p1', field_name: 'name', locale: 'de', value: 'Wrong store', updated_at: '2099-01-01',
  }];
  const requests = useFixtureEndpoint(t);
  assert.equal((await Products.get('p1')).productTitle_de, 'Daytona Deutsch');
  assert.equal(requests.find((request) => request.table === 'translations').params.get('store_id'), 'eq.kariv');
});

test('shop totals and searches include every catalogue page beyond 1000 rows while retaining tenant and publication scope', async (t) => {
  const previous = fixtures.products;
  t.after(() => { fixtures.products = previous; Products.invalidate(); });
  fixtures.products = Array.from({ length: 1200 }, (_, index) => ({
    id: `watch-${String(index).padStart(4, '0')}`, store_id: 'kariv',
    name: `Watch ${index}`, brand_id: 'omega', status: 'active', dealer_id: 'dealer1', reference_number: `REF-${index}`,
  }));
  fixtures.products.push(
    { id: 'watch-draft', store_id: 'kariv', name: 'Draft', status: 'draft' },
    { id: 'other-tenant', store_id: 'other', name: 'Another store watch', status: 'active' },
  );
  const requests = useFixtureEndpoint(t, { rowLimit: 200 });
  const results = await searchShopProducts(Products, {});
  assert.equal(results.totalCount, 1200);
  assert.equal(results.totalPages, 50);
  assert.equal((await searchShopProducts(Products, { search: 'Omega REF-1199' })).items[0].id, 'watch-1199');
  const reads = requests.filter(({ table }) => table === 'products');
  assert.deepEqual(reads.map(({ params }) => Number(params.get('offset'))), [0, 200, 400, 600, 800, 1000]);
  for (const { params } of reads) {
    assert.equal(params.get('store_id'), 'eq.kariv');
    assert.equal(params.get('status'), 'eq.active');
    assert.equal(params.get('order'), 'id.asc');
  }
  assert.equal((await Products.list()).length, 1201, 'compatibility API retains non-public rows if an existing caller is allowed to read them');
});

test('catalogue pagination stops correctly at an exact response-page boundary', async (t) => {
  const previous = fixtures.products;
  t.after(() => { fixtures.products = previous; Products.invalidate(); });
  fixtures.products = Array.from({ length: 1000 }, (_, index) => ({
    id: `watch-${String(index).padStart(4, '0')}`, store_id: 'kariv', name: `Watch ${index}`, status: 'active',
  }));
  const requests = useFixtureEndpoint(t);
  assert.equal((await Products.list()).length, 1000);
  assert.deepEqual(requests.filter(({ table }) => table === 'products').map(({ params }) => Number(params.get('offset'))), [0, 500]);
});

test('published shop reads share the public cache and refresh after catalogue invalidation', async (t) => {
  const requests = useFixtureEndpoint(t);
  const originalPrice = fixtures.products[0].price;
  t.after(() => { fixtures.products[0].price = originalPrice; Products.invalidate(); });
  const [first, second] = await Promise.all([Products.listPublished(), Products.listPublished()]);
  assert.equal(first, second);
  assert.ok(first.every((row) => row.isPublished));
  fixtures.products[0].price = 567;
  assert.equal((await Products.listPublished()).find(({ id }) => id === 'p1').price, originalPrice);
  assert.equal(requests.filter(({ table }) => table === 'products').length, 1);
  Products.invalidate();
  assert.equal((await Products.listPublished()).find(({ id }) => id === 'p1').price, 567);
  assert.equal(requests.filter(({ table }) => table === 'products').length, 2);
});

test('catalogue pagination handles a lower server cap even when a count is unavailable', async (t) => {
  const requests = useFixtureEndpoint(t, { rowLimit: 2, omitCount: true });
  assert.equal((await Products.list()).length, 5);
  assert.deepEqual(requests.filter(({ table }) => table === 'products').map(({ params }) => Number(params.get('offset'))), [0, 2, 4, 5]);
});

test('failed or incomplete catalogue pages reject the count rather than returning partial results', async (t) => {
  useFixtureEndpoint(t, { rowLimit: 2, failProductOffset: 2 });
  await assert.rejects(searchShopProducts(Products, {}), { message: 'Catalogue page failed' });
  t.mock.restoreAll();
  useFixtureEndpoint(t, { rowLimit: 2, emptyProductOffset: 2 });
  await assert.rejects(searchShopProducts(Products, {}), /catalogue response was incomplete/);
});

test('public catalog repairs only reviewed offers in named and ID filters before the database migration', async (t) => {
  const storeId = '7efd71bc-0287-4f40-8a2f-1de330c49522';
  const oldBrand = '916661e8-4543-4297-9d95-9cb98a79d0aa';
  const oldCollection = '24868ca9-6ddf-46da-b699-97cbcbda859b';
  const newBrand = 'e48abfd6-6dd0-49f7-b4f4-385ea83d35d5';
  const newCollection = 'da4dbcdc-3a5a-429a-81e4-82e1cfc31f6d';
  const offer = {
    id: 'a1ab8d57-7066-4897-9180-626b786dd2a2', store_id: storeId, status: 'active',
    name: 'Breitling Top Time B01 Cobra Shelby, AB01763A1C1X1',
    slug: 'breitling-top-time-b01-cobra-shelby-ab01763a1c1x1', reference_number: 'AB01763A1C1X1',
    brand: 'Breitling', brand_id: oldBrand, collection_id: oldCollection,
    sku: null, dealer_id: null, family_id: null,
  };
  const catalog = {
    brands: [
      { id: oldBrand, store_id: storeId, name: 'Audemars Piguet', slug: 'audemars-piguet' },
      { id: newBrand, store_id: storeId, name: 'Breitling', slug: 'breitling' },
    ],
    collections: [
      { id: oldCollection, store_id: storeId, brand_id: oldBrand, name: 'Code 11.59', slug: 'code-1159' },
      { id: newCollection, store_id: storeId, brand_id: newBrand, name: 'Top Time', slug: 'top-time' },
    ],
    products: [offer], translations: [],
  };
  const saved = envNames.map((name) => process.env[name]);
  const config = ['https://catalog.test', 'catalog-test-anon-key', storeId, 'catalog-test-server-key'];
  envNames.forEach((name, index) => { process.env[name] = config[index]; });
  let adapter;
  try {
    adapter = await import('../src/lib/supabaseData.js?reviewed-relationships');
  } finally {
    envNames.forEach((name, index) => {
      if (saved[index] === undefined) delete process.env[name];
      else process.env[name] = saved[index];
    });
  }
  useFixtureEndpoint(t, { catalog });
  const { sourceFingerprint } = await import('../src/lib/listingEditorialEvidence.js');

  for (const filters of [
    { brand: 'Breitling' }, { collection: 'Top Time' },
    { brandId: newBrand, collectionId: newCollection }, { slug: offer.slug },
  ]) {
    const [product] = await adapter.Products.filter(filters);
    assert.equal(product.id, offer.id);
    assert.equal(product.brandSlug, 'breitling');
    assert.equal(product.collectionSlug, 'top-time');
    assert.equal(product.brandId, newBrand);
    assert.equal(product.collectionId, newCollection);
  }
  assert.deepEqual(await adapter.Products.filter({ brand: 'Audemars Piguet' }), []);
  assert.deepEqual(await adapter.Products.filter({ collection: 'Code 11.59' }), []);
  const [previous] = await adapter.shapeProductRows([offer]);
  assert.equal(previous.brandId, oldBrand, 'dealer editors read the stored relationship');
  assert.deepEqual(await adapter.Products.getForEditor(offer.id), previous);
  assert.deepEqual(await adapter.Products.listPublished(), [], 'the reviewed house offer has no assigned dealer');
  const publicProduct = await adapter.Products.get(offer.id);
  for (const locale of ['en', 'de', 'cs']) {
    const signature = sourceFingerprint(previous, locale);
    assert.equal(sourceFingerprint(publicProduct, locale), signature);
    assert.notEqual(sourceFingerprint({ ...publicProduct, collectionId: oldCollection }, locale), signature);
    assert.notEqual(sourceFingerprint({ ...publicProduct, productDescription: 'Updated account' }, locale), signature);
  }
  Object.assign(offer, { brand_id: newBrand, collection_id: newCollection });
  assert.deepEqual(await adapter.Products.get(offer.id), publicProduct);

  Object.assign(offer, { brand_id: oldBrand, collection_id: oldCollection, reference_number: 'changed' });
  assert.deepEqual(await adapter.Products.filter({ brand: 'Breitling' }), []);
  assert.equal((await adapter.Products.get(offer.id)).brandId, oldBrand);

  const rolex = '4e231d0c-5e3e-4f64-aaa8-b383cafcb675';
  const yacht = 'ebcace9a-5507-43b6-add7-5a8178eae89f';
  const yachtII = '2fccbd08-e0f3-4d16-b127-4d92e4fd538b';
  const regatta = {
    ...offer, id: '9264d965-cbbb-4336-871e-790898579110', brand: 'Rolex', brand_id: rolex, collection_id: yacht,
    name: 'Rolex Yacht Master II Oyster 18K Yellow Gold White Dial Automatic Mens Watch 44mm, 116688',
    slug: 'rolex-yacht-master-ii-oyster-18k-yellow-gold-white-dial-automatic-mens-watch-44m', reference_number: '116688',
  };
  catalog.brands.push({ id: rolex, store_id: storeId, name: 'Rolex', slug: 'rolex' });
  catalog.collections.push(
    { id: yacht, store_id: storeId, brand_id: rolex, name: 'Yacht Master', slug: 'yacht-master' },
    { id: yachtII, store_id: storeId, brand_id: rolex, name: 'Yacht Master ii', slug: 'yacht-master' },
  );
  catalog.products.push(regatta);
  adapter.Products.invalidate();
  const { listingCollectionPath } = await import('../src/lib/brandCollectionRegistry.js');
  for (const storedCollection of [yacht, yachtII]) {
    regatta.collection_id = storedCollection;
    const [product] = await adapter.Products.filter({ brand: 'Rolex', collection: 'Yacht-Master II' });
    assert.equal(product.id, regatta.id);
    assert.equal(listingCollectionPath(product), '/rolex/yacht-master-ii');
    assert.deepEqual(await adapter.Products.filter({ brand: 'Rolex', collection: 'Yacht-Master' }), []);
  }
});

test('reviewed null relationships only apply to the matching store, offer and destination', async () => {
  const { withReviewedCatalogRelationship } = await import('../src/lib/reviewedCatalogRelationships.js');
  const storeId = '7efd71bc-0287-4f40-8a2f-1de330c49522';
  const brandId = '4e231d0c-5e3e-4f64-aaa8-b383cafcb675';
  const datejust = '040bc1a1-cc60-4649-b46e-2448ecc06a81';
  const brands = { [brandId]: { id: brandId, name: 'Rolex' } };
  const collections = { [datejust]: { id: datejust, name: 'Datejust', brand_id: brandId } };
  const unassigned = {
    id: 'd47b6f39-913e-494d-b1de-aa68170da304', store_id: storeId, status: 'active',
    name: 'Rolex Datejust 41 Silver Index Dial Oyster 2021, 126334', reference_number: '126334',
    slug: 'rolex-datejust-41-silver-index-dial-oyster-2021-126334',
    sku: null, family_id: null, dealer_id: null, brand: null, brand_id: null, collection_id: null,
  };
  assert.deepEqual(withReviewedCatalogRelationship(unassigned, brands, collections), {
    ...unassigned, brand_id: brandId, collection_id: datejust,
  });
  for (const changes of [
    { store_id: 'another-store' }, { name: 'replacement' }, { reference_number: 'updated' },
    { family_id: 'new-family' }, { dealer_id: 'seller' }, { sku: 'new' },
    { brand_id: brandId }, { collection_id: datejust }, { attributes: { Collection: 'new' } },
  ]) {
    const row = { ...unassigned, ...changes };
    assert.equal(withReviewedCatalogRelationship(row, brands, collections), row);
  }
  const wrongParent = { [datejust]: { ...collections[datejust], brand_id: 'different-brand' } };
  assert.equal(withReviewedCatalogRelationship(unassigned, brands, wrongParent).collection_id, null);

  const vintage = {
    ...unassigned, id: '4e831ef5-1b93-4d21-bd05-4e0f6139c360', brand: 'Rolex', brand_id: brandId,
    name: 'Rolex GMT Master Vintage Pepsi, 1675', reference_number: '1675',
    slug: 'rolex-gmt-master-vintage-pepsi-1675', collection_id: 'f0c5ad7c-ae58-45b4-a449-36ad72a52349',
  };
  assert.deepEqual(withReviewedCatalogRelationship(vintage, brands, collections), { ...vintage, collection_id: null });
});
