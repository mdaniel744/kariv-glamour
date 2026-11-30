import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as seo from '../src/lib/seo.js';
import * as merchant from '../src/lib/productMerchant.js';
import * as indexing from '../src/lib/productIndexing.js';
import * as editorial from '../src/lib/listingEditorial.js';
import { projectListingPhotoFields } from '../src/lib/listingPhotoText.js';
import * as slug from '../src/lib/slug.js';

const source = readFileSync(new URL('../app/[locale]/product/[slug]/page.jsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  fileName: 'page.jsx',
});
const helper = ts.transpileModule(readFileSync(new URL('../src/lib/publicProductRoute.js', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const layout = ts.transpileModule(readFileSync(new URL('../app/[locale]/product/[slug]/layout.jsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function productRoute(getProductBySlug) {
  const imports = {
    react: {}, 'react/jsx-runtime': {}, 'server-only': {},
    'next/navigation': {
      notFound() { throw new Error('HTTP_404'); },
      permanentRedirect(path) { throw new Error(`HTTP_308 ${path}`); },
    },
    '@/lib/base44Server': { getProductBySlug },
    '@/lib/listingNavigation': { listingNavigation: () => ({ links: [] }) },
    '@/lib/listingEditorial': editorial,
    '@/lib/listingPhotoText': { projectListingPhotoFields },
    '@/lib/seo': seo, '@/lib/productMerchant': merchant, '@/lib/productIndexing': indexing, '@/lib/slug': slug,
    '@/lib/exchangeRatesServer': {}, '@/lib/currencyContext': {},
    '@/lib/purchasePolicyServer': { getProductPurchasePolicy: async () => null },
    '@/lib/purchasePolicyUi': { publicPurchasePolicy: (policy) => policy },
    '@/components/product/ProductPageSections': {},
    '@/components/next-pages/ProductDetailPageClient': {},
  };
  function load(code) {
    const module = { exports: {} };
    compileFunction(code, ['require', 'module', 'exports'])((specifier) => {
      assert.ok(specifier in imports, `Unexpected dependency: ${specifier}`);
      return imports[specifier];
    }, module, module.exports);
    return module.exports;
  }
  imports['@/lib/publicProductRoute'] = load(helper);
  return { ...load(outputText), layout: load(layout).default };
}

const watch = {
  slug: 'test-watch', isPublished: true, productTitle: 'English watch', productDescription: 'English description',
  productTitle_en: 'English watch', productDescription_en: 'English description',
  productTitle_de: 'Deutsche Uhr', productDescription_de: 'Deutsche Beschreibung',
  productTitle_cs: 'České hodinky', productDescription_cs: '<p>Český popis hodinek.</p>',
};
const params = (locale = 'en') => ({ params: Promise.resolve({ locale, slug: watch.slug }) });

test('new listings return product-specific localized metadata before hydration', async () => {
  const product = { ...watch, referenceNumber: 'ABC-42', yearOfProduction: 2019, caseDiameter: '40 mm', sku: 'ONE-WATCH',
    productDescription: '', productDescription_en: '', productDescription_de: '', productDescription_cs: '' };
  for (const locale of ['en', 'de', 'cs']) {
    const metadata = await productRoute(async () => product).generateMetadata(params(locale));
    assert.ok(metadata.title.includes('ABC-42'));
    assert.ok(metadata.title.includes('2019'));
    assert.ok(metadata.description.includes('40 mm'));
    assert.ok(metadata.description.includes('ONE-WATCH'));
    assert.equal(metadata.openGraph.description, metadata.description);
    assert.equal(metadata.twitter.title, metadata.title);
    const projected = editorial.applyListingEditorial(product, locale);
    assert.equal(projected['shortDescription_' + locale], metadata.description);
    const schema = merchant.buildProductMerchantSchema(projected, { locale, url: 'https://24kariv.com/' + locale + '/product/test-watch' });
    assert.equal(schema.description, metadata.description);
    assert.equal(schema.offers, undefined);
    assert.equal(product['shortDescription_' + locale], undefined);
  }
});

test('published translated products explicitly allow indexing in all three storefront languages', async () => {
  const route = productRoute(async () => watch);
  for (const locale of ['en', 'de', 'cs']) {
    const metadata = await route.generateMetadata(params(locale));
    assert.equal(metadata.robots.index, true);
    assert.equal(metadata.robots.googleBot.index, true);
    assert.equal(metadata.alternates.canonical, `/${locale}/product/test-watch`);
    assert.equal(metadata.alternates.languages.cs, '/cs/product/test-watch');
    assert.deepEqual(Object.keys(metadata.alternates.languages).sort(), ['cs', 'de', 'en', 'x-default']);
    assert.equal(metadata.alternates.languages['x-default'], '/de/product/test-watch');
  }
});

test('a genuinely missing Czech description excludes only the incomplete Czech product page', async () => {
  const route = productRoute(async () => ({ ...watch, productDescription_cs: '' }));
  for (const locale of ['en', 'de', 'cs']) {
    const metadata = await route.generateMetadata(params(locale));
    assert.equal(metadata.robots.index, locale !== 'cs');
    assert.equal(metadata.robots.googleBot.index, locale !== 'cs');
    assert.equal(metadata.alternates.languages.cs, undefined);
    assert.ok(!metadata.openGraph.alternateLocale.includes('cs_CZ'));
    assert.deepEqual(Object.keys(metadata.alternates.languages).sort(), ['de', 'en', 'x-default']);
  }
});

test('legacy English and German URLs retain their displayed watch name and existing eligibility', async () => {
  const product = { isPublished: true, productTitle: 'Rolex 126234', slug: watch.slug };
  const route = productRoute(async () => product);
  for (const locale of ['de', 'en']) {
    const metadata = await route.generateMetadata(params(locale));
    assert.equal(metadata.title, product.productTitle);
    assert.equal(metadata.robots.index, true);
    assert.deepEqual(Object.keys(metadata.alternates.languages).sort(), ['de', 'en', 'x-default']);
  }
});

test('published Czech watches with no description in any language remain searchable without relaxing Merchant checks', async () => {
  const product = { ...watch, productDescription: '', productDescription_en: '', productDescription_de: '', productDescription_cs: '' };
  const route = productRoute(async () => product);
  const metadata = await route.generateMetadata(params('cs'));
  assert.equal(metadata.robots.index, true);
  assert.equal(metadata.robots.googleBot.index, true);
  assert.equal(metadata.alternates.languages.cs, '/cs/product/test-watch');
  assert.equal(merchant.hasCzechProductCopy(product), false);
  assert.equal(merchant.buildProductMerchantSchema({ ...product, price: 1000, currency: 'CZK' }, {
    locale: 'cs', url: 'https://24kariv.com/cs/product/test-watch',
  }).offers, undefined);
});

test('Czech eligibility follows the actual description fallback and requires a saved Czech title', () => {
  const product = { ...watch, productDescription: '', productDescription_en: '', productDescription_cs: '' };
  assert.equal(indexing.isProductIndexable(product, 'cs'), false, 'a German fallback must not masquerade as Czech');
  assert.equal(indexing.isProductIndexable({ ...product, productDescription_de: '' }, 'cs'), true);
  assert.equal(indexing.isProductIndexable({ ...watch, productTitle_cs: '' }, 'cs'), false);
});

test('Czech Search snippets do not use untranslated descriptions when no Czech prose is saved', () => {
  const product = { ...watch, productDescription_cs: '', shortDescription: 'English summary', metaDescription: 'English metadata' };
  assert.equal(merchant.productMetaDescription(product, 'cs'), '');
  assert.equal(merchant.productMetaDescription(product, 'en'), 'English metadata');
  assert.equal(merchant.productMetaDescription({ ...product, shortDescription_cs: 'České shrnutí' }, 'cs'), 'České shrnutí');
});

test('empty markup is not mistaken for an untranslated description or a meaningful Czech title', () => {
  const product = { ...watch, productDescription: '<p> </p>', productDescription_en: '', productDescription_de: '', productDescription_cs: '' };
  assert.equal(indexing.isProductIndexable(product, 'cs'), true);
  assert.equal(indexing.isProductIndexable({ ...product, productTitle_cs: '<p>&nbsp;</p>' }, 'cs'), false);
});

test('the sitemap uses the same Search eligibility helper as product metadata', () => {
  const sitemap = readFileSync(new URL('../src/lib/sitemapCatalog.js', import.meta.url), 'utf8');
  assert.match(sitemap, /SUPPORTED_LOCALES\.filter\(\(locale\) => isProductIndexable\(product, locale\)\)/);
  assert.doesNotMatch(sitemap, /hasCzechProductCopy/);
});

test('unpublished products return the same metadata and 404 as an absent item', async () => {
  const route = productRoute(async () => ({ ...watch, isPublished: false }));
  const missing = productRoute(async () => null);
  for (const locale of ['en', 'de', 'cs']) {
    assert.deepEqual(await route.generateMetadata(params(locale)), await missing.generateMetadata(params(locale)));
    await assert.rejects(route.layout(params(locale)), /HTTP_404/);
    await assert.rejects(route.default(params(locale)), /HTTP_404/);
  }
});

test('aliases permanently redirect to the listed canonical URL in the requested language', async () => {
  const route = productRoute(async () => watch);
  for (const locale of ['en', 'de', 'cs']) {
    const alias = { params: Promise.resolve({ locale, slug: 'translated-title' }) };
    assert.equal((await route.generateMetadata(alias)).alternates.canonical, `/${locale}/product/${watch.slug}`);
    await assert.rejects(route.layout(alias), new Error(`HTTP_308 /${locale}/product/${watch.slug}`));
    await assert.rejects(route.default(alias), new Error(`HTTP_308 /${locale}/product/${watch.slug}`));
  }
});

test('confirmed missing products remain not-found and noindex', async () => {
  const route = productRoute(async () => null);
  const metadata = await route.generateMetadata(params());
  assert.equal(metadata.robots.index, false);
  assert.deepEqual(metadata.alternates.languages, {});
  await assert.rejects(route.layout(params()), /HTTP_404/);
  await assert.rejects(route.default(params()), /HTTP_404/);
});

test('failed product or translation reads never produce successful noindex metadata or false 404s', async () => {
  const failure = new Error('Temporary catalogue failure');
  const route = productRoute(async () => { throw failure; });
  await assert.rejects(route.generateMetadata(params('cs')), failure);
  await assert.rejects(route.default(params('cs')), failure);
});
