import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as seo from '../src/lib/seo.js';
import * as merchant from '../src/lib/productMerchant.js';
import * as indexing from '../src/lib/productIndexing.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import * as productEdition from '../src/lib/productEdition.js';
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
    '@/lib/listingEditorial': editorial, '@/lib/productEdition': productEdition, '@/lib/localizedHref': { localizedHref },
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
  id: 'p1', slug: 'test-watch', isPublished: true, dealerId: 'dealer', dealerName: 'Musteruhren',
  brand: 'Rolex', referenceNumber: '126200', condition: 'gebraucht',
  productImages: ['https://catalog.test/watch.jpg'], productTitle_de: 'Rolex Datejust',
  productDescription_de: '<p>Diese Uhr hat ein silbernes Zifferblatt und ein Armband aus Edelstahl.</p>',
};
const params = (locale = 'de', slug = watch.slug) => ({ params: Promise.resolve({ locale, slug }) });

test('eligible German metadata self-canonicalizes at the root product URL', async () => {
  const route = productRoute(async () => watch);
  const meta = await route.generateMetadata(params());
  assert.equal(meta.robots.index, true);
  assert.equal(meta.alternates.canonical, '/product/test-watch');
  assert.equal(meta.alternates.languages['x-default'], '/product/test-watch');
  for (const language of ['en', 'cs', 'fr', 'es']) {
    const localized = await route.generateMetadata(params(language));
    assert.equal(localized.robots.index, true);
    assert.equal(localized.alternates.canonical, '/' + language + '/product/test-watch');
    assert.equal(localized.alternates.languages[language], localized.alternates.canonical);
    assert.deepEqual(localized.alternates.languages, meta.alternates.languages);
    assert.equal(localized.openGraph.url, localized.alternates.canonical);
    assert.match(localized.description, /126200/);
    assert.doesNotMatch(localized.description, /silbernes Zifferblatt/);
    await assert.rejects(route.layout(params(language, 'historical-title')), new Error('HTTP_308 ' + localized.alternates.canonical));
  }
  assert.deepEqual(await route.generateMetadata(params('xx')), {});
  await assert.rejects(route.layout(params('xx')), /HTTP_404/);
});

test('German publication requires real copy, photos, essential facts and a verified seller', () => {
  assert.equal(indexing.isProductIndexable(watch, 'de'), true);
  for (const change of [
    { isPublished: false }, { dealerName: '' }, { dealerId: null }, { brand: '' }, { condition: '' },
    { referenceNumber: '' }, { productImages: ['data:image/svg+xml,123'] },
    { productImages: ['https://catalog.test/placeholder.jpg'] },
    { productTitle_de: '', productTitle: 'An English source title' },
    { productDescription_de: '<p>&nbsp;</p>', productDescription: 'Full English dealer account.' },
    { productDescription_de: watch.productTitle_de },
    { productDescription_de: 'This example is fitted with a blue dial and a steel bracelet.' },
  ]) assert.equal(indexing.isProductIndexable({ ...watch, ...change }, 'de'), false, JSON.stringify(change));
  for (const locale of ['en', 'de', 'cs', 'fr', 'es']) {
    assert.equal(indexing.isProductIndexable(watch, locale), true);
    assert.equal(indexing.isProductIndexable({ ...watch, productDescription_de: '' }, locale), false);
    assert.equal(indexing.isProductIndexable({ ...watch, dealerName: '' }, locale), false);
  }
  assert.equal(indexing.isProductIndexable(watch, 'ru'), false);
  const { productTitle_de: productTitle, productDescription_de: productDescription, ...facts } = watch;
  assert.equal(indexing.isProductIndexable({ ...facts, sourceLocale: 'de', productTitle, productDescription }), true);
  assert.equal(indexing.isProductIndexable({ ...facts, productTitle, productDescription }), false);
});

test('unpublished, incomplete and absent listings return generic noindex metadata', async () => {
  const absent = productRoute(async () => null);
  const meta = await absent.generateMetadata(params());
  assert.equal(meta.robots.index, false);
  await assert.rejects(absent.layout(params()), /HTTP_404/);
  await assert.rejects(absent.default(params()), /HTTP_404/);
  for (const change of [{ isPublished: false }, { productDescription_de: '' }, { dealerName: '' }]) {
    const route = productRoute(async () => ({ ...watch, ...change }));
    assert.deepEqual(await route.generateMetadata(params()), meta);
  }
});

test('an eligible alias redirects straight to the canonical German product', async () => {
  const route = productRoute(async () => watch);
  const alias = params('de', 'historical-title');
  assert.equal((await route.generateMetadata(alias)).alternates.canonical, '/product/test-watch');
  await assert.rejects(route.layout(alias), new Error('HTTP_308 /product/test-watch'));
  await assert.rejects(route.default(alias), new Error('HTTP_308 /product/test-watch'));
});

test('temporary product failures never turn into missing or noindex pages', async () => {
  const failure = new Error('Temporary catalogue failure');
  const route = productRoute(async () => { throw failure; });
  await assert.rejects(route.generateMetadata(params()), failure);
  await assert.rejects(route.default(params()), failure);
});

test('social previews use the alt text for the selected photo and preserve the product URL', async () => {
  const images = ['https://catalog.test/watch.jpg', 'https://catalog.test/bracelet.jpg'];
  const route = productRoute(async () => ({ ...watch, productImages: images, featuredImage: images[1],
    imageAlts: ['Datejust von vorn', 'Schließe des Stahlbands'] }));
  const meta = await route.generateMetadata(params());
  assert.deepEqual(meta.openGraph.images, [{ url: images[1], alt: 'Schließe des Stahlbands' }]);
  assert.deepEqual(meta.twitter.images, meta.openGraph.images);
  assert.equal(meta.alternates.canonical, '/product/test-watch');
});
