import test from 'node:test';
import * as browse from '../src/lib/browseCopy.js';
import * as locales from '../src/lib/locales.js';
import * as editions from '../src/lib/watchResearch/editions.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as catalogs from '../src/lib/brandSeoRegistry.js';
import * as collections from '../src/lib/brandCollectionRegistry.js';
import * as content from '../src/lib/contentIndexing.js';
import * as discovery from '../src/lib/commercialDiscovery.js';
import * as research from '../src/lib/watchResearch/articles.js';
import * as media from '../src/lib/watchResearch/media.js';
import * as xml from '../src/lib/sitemapXml.js';
import * as seo from '../src/lib/seo.js';
import * as slug from '../src/lib/slug.js';
import * as identity from '../src/lib/seoProductIdentity.js';
import * as editorial from '../src/lib/listingEditorial.js';
import * as selectors from '../src/lib/collectionPageProducts.js';
import * as rolexData from '../src/lib/rolexData.js';
import { BRAND_DATA } from '../src/lib/constants.js';
import { EDITORIAL_GUIDES } from '../src/lib/editorialGuides.js';

const watch = {
  id: 'example', slug: 'rolex-oyster', productTitle_de: 'Rolex Oyster Perpetual', productTitle: 'Rolex Oyster Perpetual',
  brand: 'Rolex', collection: 'Oyster Perpetual', gender: 'Men', isPublished: true, price: 4000,
  stockQuantity: 1, availability: 'In Stock', currency: 'EUR', productImages: [], referenceNumber: '124300',
};
const getLanding = catalogs.getSeoLandingRoute;
const params = slug => ({ params: { slug, locale: 'de' } });
function load(path, imports) {
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }, fileName: path,
  });
  const module = { exports: {} };
  compileFunction(outputText, ['require', 'module', 'exports'])(name => {
    assert.ok(name in imports, 'Unexpected dependency ' + name);
    return imports[name];
  }, module, module.exports);
  return module.exports;
}
const common = {
  '@/lib/browseCopy': browse, '@/lib/locales': locales, '@/lib/watchResearch/editions': editions,
  '@/components/seo/LocalizedCatalog': () => null, '@/components/guides/ResearchSources': () => null,
  '@/components/shared/MediaImage': () => null,
  react: React, 'react/jsx-runtime': jsxRuntime, '@/lib/brandSeoRegistry': catalogs, '@/lib/brandCollectionRegistry': collections,
  '@/lib/watchResearch/articles': research, '@/lib/watchResearch/media': media, '@/lib/seo': seo,
  'next/navigation': { notFound() { throw Error('404'); }, permanentRedirect(path) { throw Error('308 ' + path); } },
  'next/link': ({ href, children }) => React.createElement('a', { href }, children),
};

test('commercial sitemap follows inventory and retains guides through empty feeds and after recovery', async () => {
  let products = [];
  const route = load('app/sitemap-pages.xml/route.js', {
    ...common,
    'next/server': { connection() {} }, '@/lib/constants': { BRAND_DATA },
    '@/lib/supabaseData': { isCatalogDatabaseConfigured: true, STORE_ID: 'sample' },
    '@/lib/base44Server': { getPublishedProducts() { if (!products) throw Error('unavailable'); return products; } },
    '@/lib/contentIndexing': content, '@/lib/commercialDiscovery': discovery,
    '@/lib/editorialGuides': { EDITORIAL_GUIDES }, '@/lib/sitemapXml': xml,
  });
  const empty = await route.GET();
  assert.equal(empty.status, 200);
  const body = await empty.text();
  assert.match(body, /\/rolex-story<\/loc>/);
  assert.match(body, /\/guides\//);
  assert.doesNotMatch(body, /\/brands\/rolex|\/rolex\/oyster-perpetual|\/rolex-herren/);
  products = [{ ...watch, stockQuantity: 0 }, { ...watch, price: 0 }, { ...watch, isPublished: false }];
  assert.equal(await (await route.GET()).text(), body);
  products = null;
  const outage = await route.GET();
  assert.equal(outage.status, 503);
  assert.equal(outage.headers.get('retry-after'), '300');
  assert.equal(outage.headers.get('cache-control'), 'no-store');
  products = [watch];
  const recovered = await (await route.GET()).text();
  for (const path of ['brands/rolex', 'rolex/oyster-perpetual', 'rolex-herren']) assert.ok(recovered.includes('/' + path + '</loc>'), path);
  assert.doesNotMatch(recovered, /\/rolex-kaufen|\/rolex-oyster-perpetual-kaufen|\/rolex-damen|\/brands\/omega/);
});

test('buying pages consolidate exact populated selections, retain narrower filters, and leave guides independent', async () => {
  const inStock = discovery.inventoryReader([watch]);
  const empty = discovery.inventoryReader([]);
  for (const [slug, target] of [['rolex-kaufen', '/brands/rolex'], ['rolex-oyster-perpetual-kaufen', '/rolex/oyster-perpetual']]) {
    const route = getLanding(slug);
    assert.equal((await discovery.selectCommercialPage(inStock, route)).destination, target);
    assert.equal((await discovery.selectCommercialPage(empty, route)).destination, null);
  }
  for (const slug of ['rolex-herren', 'rolex-damen', 'rolex-gebraucht-kaufen', 'panerai-luminor-44mm', 'rolex-story']) {
    assert.equal(discovery.equivalentDestination(getLanding(slug)), null, slug);
  }
  const route = collections.getBrandCollection('rolex', 'oyster-perpetual');
  const alias = discovery.inventoryReader([{ ...watch, collection: 'Unassigned', collectionRouteName: 'Oyster Perpetual' }]);
  assert.equal((await discovery.collectionOffers(alias, route)).length, 1);
});

test('Oyster Perpetual renders the real empty Rolex view, updates robots with inventory and recovers after a failed read', async () => {
  let items = [];
  const Products = { filter(...args) {
    if (!items) throw Error('catalogue unavailable');
    return discovery.inventoryReader(items).filter(...args);
  } };
  const loader = load('src/lib/seoProductLinks.js', {
    ...common, react: { cache: fn => fn }, 'server-only': {}, './contentIndexing.js': content, './commercialDiscovery.js': discovery,
    './supabaseData.js': { Products, isCatalogDatabaseConfigured: true },
    './slug.js': slug, './seo.js': seo, './seoProductIdentity.js': identity, './collectionPageProducts.js': selectors, './listingEditorial.js': editorial,
  });
  const Rolex = load('src/page-content/RolexCollectionPage.jsx', {
    ...common, '@/components/shared/ProductCard': () => null, '@/components/LocalizedLink': ({ children }) => children,
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    '@/lib/localize': { useLocalizedField: () => ({ localize: (row, key) => seo.localizedField(row, key, 'de') }) },
    '@/hooks/useSEO': { useSEO() {} }, 'framer-motion': { motion: { div: ({ children }) => children } },
    'lucide-react': { ChevronRight: () => null }, '@/lib/rolexData': rolexData, '@/components/shared/TrustBar': () => null,
  }).default;
  const Collection = load('src/components/next-pages/BrandCollectionRoute.jsx', {
    ...common, '@/lib/seoProductLinks': loader,
    '@/components/next-pages/BrandCollectionPageClient': ({ slug, initialInventory }) => React.createElement(Rolex, {
      slug, products: initialInventory.cards || [], total: initialInventory.cards?.length || 0, loading: !initialInventory.cards,
    }),
  });
  const Buy = load('app/[locale]/[slug]/page.jsx', {
    ...common, '@/lib/seoProductLinks': loader, '@/components/next-pages/SeoLandingRouteClient': () => null,
    '@/components/guides/BrandResearchArticle': () => null, '@/components/seo/RelatedProductLinks': () => null,
  });
  const getMeta = () => Collection.buildBrandCollectionMetadata(params('oyster-perpetual'), 'rolex');
  const buy = params('rolex-oyster-perpetual-kaufen');
  assert.equal((await getMeta()).robots.index, false);
  assert.equal((await getMeta()).robots.follow, true);
  assert.equal((await Buy.generateMetadata(buy)).robots.index, false);
  const html = renderToStaticMarkup(await Collection.default({ ...params('oyster-perpetual'), routeKey: 'rolex' }));
  assert.match(html, /Modellführer/);
  assert.match(html, /derzeit keine Angebote/);
  assert.match(html, /href="\/shop"/);
  assert.doesNotMatch(html, /collectionPage.watchesTitle/);
  assert.doesNotMatch((await getMeta()).title, /kaufen/i);
  assert.match(html, /Oyster Perpetual/);
  assert.match(html, /https:\/\/24kariv.com\/rolex\/oyster-perpetual/);
  items = null;
  assert.equal((await getMeta()).robots.index, true);
  assert.equal((await Buy.generateMetadata(buy)).robots.index, true);
  assert.equal((await Buy.generateMetadata(params('rolex-story'))).robots.index, true);
  assert.equal((await loader.loadCollectionPageProducts(collections.getBrandCollection('rolex', 'oyster-perpetual'), 'de')).cards, null);
  items = [watch];
  assert.equal((await getMeta()).robots.index, true);
  assert.equal((await Buy.generateMetadata(buy)).alternates.canonical, '/rolex/oyster-perpetual');
  await assert.rejects(Buy.default(buy), /308 \/rolex\/oyster-perpetual/);
  assert.equal((await Buy.generateMetadata(params('rolex-herren'))).robots.index, true);
  assert.equal((await Buy.generateMetadata(params('rolex-damen'))).robots.index, false);
  for (const locale of ['en', 'cs', 'fr', 'es']) {
    const canonical = locales.languagePath('/rolex/oyster-perpetual', locale);
    const selection = { params: { locale, slug: 'oyster-perpetual' } };
    const alias = { params: { locale, slug: 'rolex-oyster-perpetual-kaufen' } };
    const meta = await Collection.buildBrandCollectionMetadata(selection, 'rolex');
    assert.equal(meta.alternates.canonical, canonical);
    assert.equal(meta.alternates.languages.de, '/rolex/oyster-perpetual');
    assert.equal(meta.robots.index, true);
    assert.equal((await Buy.generateMetadata(alias)).alternates.canonical, canonical);
    await assert.rejects(Buy.default(alias), new Error('308 ' + canonical));
  }
});
