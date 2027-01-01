import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as xml from '../src/lib/sitemapXml.js';
import * as slug from '../src/lib/slug.js';
import * as seo from '../src/lib/seo.js';
import * as products from '../src/lib/productIndexing.js';
import * as guides from '../src/lib/guideIndexing.js';
import * as content from '../src/lib/contentIndexing.js';
import { getAllLegalPageFallbacks } from '../src/lib/legalPageFallbacks.js';

const source = readFileSync(new URL('../src/lib/sitemapCatalog.js', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
function catalog({ readProducts = () => [], readBrands = () => [], readLegal = () => [],
  readGuides = () => [], configured = true } = {}) {
  const imports = {
    'server-only': {}, 'next/cache': { unstable_cache: (cb) => cb }, 'next/server': { connection: async () => {} },
    '@/lib/base44Server': { getPublishedProducts: readProducts, getLegalPages: readLegal },
    '@/lib/supabaseData': { Brands: { list: readBrands }, STORE_ID: 'test', isCatalogDatabaseConfigured: configured },
    '@/lib/publishedGuides': { getPublishedGuides: readGuides },
    '@/lib/editorialGuides': { EDITORIAL_GUIDES: [{ slug: 'built-in' }] },
    '@/lib/constants': { BRAND_DATA: [{ slug: 'rolex' }] },
    '@/lib/guideIndexing': guides, '@/lib/slug': slug, '@/lib/seo': seo, '@/lib/contentIndexing': content,
    '@/lib/productIndexing': products, '@/lib/sitemapXml': xml,
  };
  const exports = {};
  compileFunction(outputText, ['require', 'exports', 'console'])((key) => {
    assert.ok(key in imports, key);
    return imports[key];
  }, exports, { error() {} });
  return exports.catalogSitemap;
}

test('the sitemap index contains distinct child files at the canonical origin root', () => {
  assert.deepEqual([...xml.sitemapIndexXml().matchAll(/<loc>([^<]+)<\/loc>/g)].map((entry) => entry[1]), [
    'https://24kariv.com/sitemap-pages.xml', 'https://24kariv.com/sitemap-products.xml', 'https://24kariv.com/sitemap-content.xml',
  ]);
});

test('preview and manual staging builds emit noindex for otherwise eligible pages', () => {
  for (const [name, value] of [['KARIV_NOINDEX', '1'], ['VERCEL_ENV', 'preview'], ['NODE_ENV', 'development']]) {
    const previous = process.env[name];
    try {
      process.env[name] = value;
      const meta = seo.localizedMetadata({ locale: 'de', path: 'shop?page=2', title: 'Uhren' });
      assert.equal(meta.robots.index, false);
      assert.equal(meta.robots.googleBot.index, false);
      assert.deepEqual(meta.alternates, { canonical: '/shop?page=2' });
    } finally {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    }
  }
});

test('sitemap output is localized, escaped, deduplicated and only dated on evidence', () => {
  const record = { path: 'guides/two&three', locales: ['de', 'en', 'cs'], lastModified: '2026-08-17' };
  const result = xml.sitemapUrlsetXml([record, record, { path: 'brands/other', locales: ['de'], lastModified: 'invalid' }, { path: 'guides/foreign', locales: ['en'] }]);
  assert.equal((result.match(/<url>/g) || []).length, 4);
  assert.doesNotMatch(result, /guides\/foreign/);
  assert.equal((result.match(/hreflang="x-default"/g) || []).length, 3);
  assert.equal((result.match(/<lastmod>2026-08-17T00:00:00\.000Z<\/lastmod>/g) || []).length, 3);
  assert.match(result, /<loc>https:\/\/24kariv\.com\/guides\/two&amp;three<\/loc>/);
  for (const invalid of ['..', '%2e%2e', '/en', 'slug#fragment', 'slug?user=1', 'space ']) assert.equal(xml.isRouteSegment(invalid), false);
});

test('a cold database outage does not publish a partial inventory or suppress an independent child', async () => {
  let available = false;
  let published = true;
  const generate = catalog({
    readProducts: () => {
      if (!available) throw new Error('network unavailable');
      return [{ id: 'p1', slug: 'watch', brand: 'Independent', isPublished: published, availability: 'In Stock', stockQuantity: 1, currency: 'EUR', price: 2400, dealerId: 'dealer', dealerName: 'Musteruhren',
        productTitle_de: 'Independent Uhr', productDescription_de: 'Diese Uhr hat ein silbernes Zifferblatt und ein Armband aus Edelstahl.',
        productImages: ['https://cdn.example.com/watch.jpg'], referenceNumber: '126200', condition: 'gebraucht' },
        { slug: 'archived', isPublished: false }];
    },
    readBrands: () => [{ slug: 'empty', brandName: 'Empty', shortDescription: 'Empty' },
      { slug: 'written', shortDescription_de: 'Unabhängiger Hersteller.' }, { slug: 'independent', brandName: 'Independent' }],
    readLegal: getAllLegalPageFallbacks,
  });
  const cold = await generate('products');
  assert.equal(cold.status, 503);
  assert.equal(cold.headers.get('retry-after'), '300');
  assert.equal(cold.headers.get('cache-control'), 'no-store');
  assert.doesNotMatch(await cold.text(), /<urlset>/);
  const other = await generate('content');
  assert.equal(other.status, 200);
  assert.match(await other.text(), /\/legal\/impressum/);
  available = true;
  const recovered = await generate('products');
  assert.equal(recovered.status, 200);
  const body = await recovered.text();
  assert.match(body, /\.com\/product\/watch/);
  assert.match(body, /\.com\/brands\/independent/);
  assert.doesNotMatch(body, /\.com\/brands\/written/);
  assert.match(body, /\.com\/dealer-profile\/dealer/);
  assert.doesNotMatch(body, /archived|brands\/empty|\/(?:de|cz)\//);
  published = false;
  const afterWithdrawal = await (await generate('products')).text();
  assert.doesNotMatch(afterWithdrawal, /product\/watch|dealer-profile\/dealer|brands\/independent/);
  assert.equal((await catalog({ configured: false })('products')).status, 503);
  const empty = await catalog()('products');
  assert.equal(empty.status, 200);
  assert.equal((await empty.text()).match(/<url>/g).length, 5);
});

test('empty legal bodies and guide fallbacks are absent from canonical entries and alternates', async () => {
  const generate = catalog({
    readLegal: () => [{ slug: 'empty', title: 'Draft', content: '<p>&nbsp;</p>' },
      { slug: 'published', title_de: 'Richtlinie', content_de: 'Inhalt' }],
    readGuides: () => [{ id: 'no-slug', title_cs: 'Nákup', content_cs: 'Text' },
      { slug: 'built-in', title: 'Legacy', content: 'Text' }],
  });
  const body = await (await generate('content')).text();
  assert.match(body, /\.com\/legal\/published/);
  assert.doesNotMatch(body, /guides\/no-slug/);
  assert.doesNotMatch(body, /empty|built-in|\/(?:de|en)\/guides\/no-slug|\/(?:en|cs)\/legal\/published/);
  const fail = catalog({ readLegal: () => { throw new Error('failed after first page'); } });
  assert.equal((await fail('content')).status, 503);
});
