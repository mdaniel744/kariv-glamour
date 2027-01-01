import test from 'node:test';
import * as browse from '../src/lib/browseCopy.js';
import * as locales from '../src/lib/locales.js';
import * as editions from '../src/lib/watchResearch/editions.js';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { SEO_LANDING_ROUTES as routes } from '../src/lib/brandSeoRegistry.js';
import { getResearchArticle, canonicalSeoSlug } from '../src/lib/watchResearch/articles.js';
import { SOURCES, REVIEW_DATE } from '../src/lib/watchResearch/sources.js';
import { COMPARISONS } from '../src/lib/watchResearch/comparisons.js';
import { guideCollectionLinks, landingCollectionLink } from '../src/lib/watchResearch/guideCollections.js';
import { BRAND_COLLECTION_GROUPS, BRAND_COLLECTION_ROUTES, BRAND_DIRECTORY_LINKS } from '../src/lib/brandCollectionRegistry.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import { BRAND_RESEARCH } from '../src/lib/watchResearch/brands.js';
import { CZECH_BRAND_PROFILES } from '../src/lib/watchResearch/czech.js';
import { EDITORIAL_GUIDES } from '../src/lib/editorialGuides.js';
import { getGuideMedia } from '../src/lib/watchResearch/media.js';
import { BRAND_DATA } from '../src/lib/constants.js';
import * as seo from '../src/lib/seo.js';
import * as contentIndexing from '../src/lib/contentIndexing.js';
import { getSiteUrl, localizedMetadata } from '../src/lib/seo.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function loadSource(path, imports) {
  const { outputText } = ts.transpileModule(read(path), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }, fileName: path,
  });
  const module = { exports: {} };
  compileFunction(outputText, ['require', 'module', 'exports'])((name) => {
    assert.ok(name in imports, 'Unexpected dependency: ' + name);
    return imports[name];
  }, module, module.exports);
  return module.exports;
}
test('all 261 existing SEO routes have bilingual researched content; all 71 guides have explicit topics', () => {
  assert.equal(routes.length, 261);
  assert.equal(routes.filter((route) => route.pageData.isGuide).length, 71);
  for (const route of routes) for (const locale of ['en', 'de']) {
    const article = getResearchArticle(route, locale);
    assert.ok(article, route.slug + ':' + locale);
    assert.ok(article.title.length > 5);
    assert.ok(article.excerpt.length > 60);
    assert.ok(article.sections.length >= 3);
    assert.ok(article.sections.every((section) => section.paragraphs.every((text) => typeof text === 'string' && text.length > 80)));
    assert.equal(new Set(article.sections.map((section) => section.id)).size, article.sections.length);
    assert.ok(article.sources.length);
    for (const id of article.sources) assert.ok(SOURCES[id], id);
    const revised = route.pageData.isGuide && (['story', 'choice'].includes(article.topic)
      || (locale === 'de' && ['price', 'vintage', 'maintenance', 'newPreowned'].includes(article.topic) && canonicalSeoSlug(route, routes) === route.slug));
    assert.equal(article.dateModified, revised ? '2026-12-27' : REVIEW_DATE, route.slug);
    if (locale === 'de') assert.notEqual(article.sections[0].paragraphs[0], getResearchArticle(route, 'en').sections[0].paragraphs[0]);
  }
});

test('every canonical German guide adds advice absent from the other guides', () => {
  const guides = routes.filter(route => route.pageData.isGuide && canonicalSeoSlug(route, routes) === route.slug);
  const copies = guides.map(route => getResearchArticle(route, 'de').sections.flatMap(section => section.paragraphs));
  const all = copies.flat();
  for (const [index, paragraphs] of copies.entries()) {
    assert.ok(paragraphs.some(p => all.indexOf(p) === all.lastIndexOf(p)), guides[index].slug);
  }
});

test('canonical aliases have no chains, preserve brand and cannot cross different shopping filters', () => {
  for (const route of routes) {
    const slug = canonicalSeoSlug(route, routes);
    const target = routes.find((item) => item.slug === slug);
    assert.ok(target, route.slug);
    assert.equal(canonicalSeoSlug(target, routes), slug);
    assert.equal(target.pageKey, route.pageKey);
    assert.equal(!!target.pageData.isGuide, !!route.pageData.isGuide);
    if (!route.pageData.isGuide) {
      assert.deepEqual(target.pageData.collectionFilter || target.pageData.filter || {}, route.pageData.collectionFilter || route.pageData.filter || {});
      assert.equal(String(target.pageData.clientFilter || ''), String(route.pageData.clientFilter || ''));
    }
  }
  for (const locale of locales.SUPPORTED_LOCALES) {
    const titles = routes.filter((route) => canonicalSeoSlug(route, routes) === route.slug).map((route) => editions.researchEdition(route, locale).title);
    assert.equal(new Set(titles).size, titles.length, locale + ' canonical titles must be unique');
  }
});

test('each edition has an independent canonical and reciprocal language URLs on 24kariv despite old environment values', () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = 'https://karivglamour.com';
  try {
    assert.equal(getSiteUrl(), 'https://24kariv.com');
    for (const locale of locales.SUPPORTED_LOCALES) {
      const metadata = localizedMetadata({ locale, path: 'rolex-maintenance', title: 'Rolex care', description: 'Care guide' });
      assert.equal(metadata.alternates.canonical, locales.languagePath('/rolex-maintenance', locale));
      assert.deepEqual(metadata.alternates.languages, locales.languageUrls('/rolex-maintenance'));
      assert.equal(metadata.robots.index, true);
    }
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
  assert.match(read('app/[locale]/layout.jsx'), /metadataBase: new URL\(getSiteUrl\(\)\)/);
  assert.match(read('app/robots.js'), /sitemap:.*siteUrl/);
});

test('sitemap removes aliases and false freshness and no longer limits public products to 500', () => {
  const sitemap = read('app/sitemap-pages.xml/route.js');
  assert.match(sitemap, /canonicalSeoSlug\(route, SEO_LANDING_ROUTES\) !== route.slug/);
  assert.doesNotMatch(sitemap, /new Date\(/);
  assert.doesNotMatch(read('src/lib/base44Server.js'), /getPublishedProducts\(limit = 500\)/);
  assert.match(read('src/lib/sitemapCatalog.js'), /getPublishedGuides/);
});

test('guides render research on the server, preserve legacy aliases and avoid unnecessary product loading', () => {
  const route = read('app/[locale]/[slug]/page.jsx');
  assert.match(route, /!route.pageData.isGuide && <SeoLandingRouteClient/);
  assert.match(route, /<BrandResearchArticle/);
  assert.match(read('src/components/next-pages/BrandCollectionRoute.jsx'), /permanentRedirect/);
  const article = read('src/components/guides/BrandResearchArticle.jsx');
  assert.doesNotMatch(article, /use client|opacity: 0|dangerouslySetInnerHTML/);
  assert.match(article, /SourceLinks/);
  assert.match(article, /\/guides\//);
  assert.match(read('app/[locale]/(public)/guides/page.jsx'), /id="brand-guides"/);
  assert.match(read('app/[locale]/(public)/guides/[slug]/page.jsx'), /getPublishedGuide\(slug\)/);
});

test('primary citations, comparison tables and existing editorial guides are complete in both languages', () => {
  for (const source of Object.values(SOURCES)) {
    assert.equal(new URL(source.url).protocol, 'https:');
    assert.ok(source.publisher && source.title);
    assert.equal(source.accessed, REVIEW_DATE);
  }
  for (const comparison of Object.values(COMPARISONS)) {
    for (const row of comparison.rows) for (const key of ['label', 'left', 'right']) for (const locale of ['en', 'de']) assert.ok(row[key][locale]);
    for (const id of comparison.sources) assert.ok(SOURCES[id]);
  }
  for (const guide of EDITORIAL_GUIDES) {
    const revised = guide.translations.en.sections.some((section) => section.id === 'seller-inventory');
    assert.equal(guide.dateModified, revised ? '2026-11-29' : REVIEW_DATE);
    assert.ok(guide.sources.length);
    for (const locale of ['en', 'de']) assert.ok(guide.translations[locale].sections.find((section) => section.id === 'source-check'));
  }
});

test('every brand guide server-renders one heading, meaningful content and clickable local/source links', () => {
  const imports = {
    'react/jsx-runtime': jsxRuntime,
    'next/link': ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children),
    '@/lib/locales': locales,
    '@/lib/brandSeoRegistry': { SEO_LANDING_ROUTES: routes },
    '@/lib/watchResearch/articles': { getResearchArticle, canonicalSeoSlug },
    '@/lib/watchResearch/sources': { SOURCES, REVIEW_DATE },
    '@/lib/watchResearch/comparisons': { COMPARISONS },
    '@/lib/watchResearch/guideCollections': { guideCollectionLinks, landingCollectionLink },
    '@/lib/watchResearch/brands': { BRAND_RESEARCH },
    '@/lib/watchResearch/czech': { CZECH_BRAND_PROFILES },
    '@/lib/watchResearch/media': { getGuideMedia },
    '@/components/shared/MediaImage': ({ src, alt, className, sizes, priority }) => React.createElement('img', { src, alt, className, sizes, loading: priority ? 'eager' : 'lazy' }),
  };
  imports['./GuideFigure'] = loadSource('src/components/guides/GuideFigure.jsx', imports);
  imports['./ResearchSources'] = loadSource('src/components/guides/ResearchSources.jsx', imports);
  const Article = loadSource('src/components/guides/BrandResearchArticle.jsx', imports).default;
  const commercial = routes.find((route) => route.slug === 'rolex-submariner-kaufen');
  const comparison = renderToStaticMarkup(React.createElement(Article, {
    route: routes.find(route => route.slug === 'rolex-herren'), locale: 'de', compact: true,
    products: [
      { slug: 'one', title: 'Rolex Eins', reference: '124300', year: '2022', diameter: '41 mm', box: true, papers: false },
      { slug: 'two', title: 'Rolex Zwei', reference: 'unknown', year: 'unbekannt', diameter: '36.5 mm', papers: null },
    ],
  }));
  for (const fact of ['href="/product/one"', 'href="/product/two"', '124300', '2022', '41 mm und 36,5 mm', '>Ja<', '>Nein<', 'Keine Angabe']) {
    assert.ok(comparison.includes(fact), fact);
  }
  assert.doesNotMatch(comparison, /unknown|unbekannt|undefined|>null</);
  const mixed = { ...commercial, pageData: { filter: { collection: ['Submariner', 'Daytona'] } } };
  assert.equal(landingCollectionLink(mixed), null);
  for (const [slug, path] of [
    ['rolex-submariner-kaufen', '/rolex/submariner'], ['rolex-daytona-kaufen', '/rolex/daytona'],
    ['omega-seamaster-kaufen', '/omega/seamaster'], ['omega-moonwatch-kaufen', '/omega/speedmaster-moonwatch'],
    ['rolex-damen', '/brands/rolex'],
  ]) for (const locale of ['de', 'en', 'cs']) {
    const route = routes.find((item) => item.slug === slug);
    const html = renderToStaticMarkup(React.createElement(Article, { route, locale, compact: true }));
    assert.ok(html.includes(`href="${locales.languagePath(path, locale)}"`), `${locale}/${slug} should link to ${path}`);
  }
  const knownPaths = new Set([
    '/', '/guides',
    ...BRAND_COLLECTION_ROUTES.map((route) => `/${route.pathPrefix}/${route.collection.slug}`),
    ...routes.flatMap((route) => ['/' + route.slug, '/brands/' + route.brandSlug]),
    ...EDITORIAL_GUIDES.map((guide) => '/guides/' + guide.slug),
  ]);
  const localPaths = Object.fromEntries(['de', 'en', 'cs'].map(locale =>
    [locale, new Set([...knownPaths].map(path => locales.languagePath(path, locale)))],
  ));
  for (const route of routes.filter((item) => item.pageData.isGuide)) for (const locale of ['en', 'de', 'cs']) {
    const html = renderToStaticMarkup(React.createElement(Article, { route, locale }));
    if (route.slug === 'omega-speedmaster-oder-seamaster') {
      for (const slug of ['speedmaster', 'seamaster']) assert.ok(html.includes(`href="${locales.languagePath("/omega/" + slug, locale)}"`));
    }
    if (route.slug === 'grand-seiko-snowflake-vs-shunbun') {
      for (const slug of ['grand-seiko-snowflake', 'grand-seiko-shunbun']) assert.ok(html.includes(`href="${locales.languagePath(slug, locale)}"`));
    }
    assert.equal((html.match(/<h1\b/g) || []).length, 1, route.slug);
    assert.doesNotMatch(html, /<time\b|min read|Min\. Lesezeit|Sources checked on/);
    assert.ok(html.includes(locale === 'cs' ? 'Zdroje a další čtení' : locale === 'de' ? 'Quellen zum Weiterlesen' : 'References and further reading'));
    assert.match(html, /<figure/);
    assert.match(html, /loading="eager"/);
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (href.startsWith('/')) assert.ok(localPaths[locale].has(href), href);
      if (href.startsWith('#')) assert.ok(html.includes('id="' + href.slice(1) + '"'), href);
      if (href.startsWith('https:')) assert.ok(Object.values(SOURCES).some((source) => source.url === href), href);
    }
  }
});

test('all guide images are existing local assets with translated alt text and no unresolved paths', () => {
  for (const route of routes.filter((item) => item.pageData.isGuide)) for (const locale of ['en', 'de', 'cs']) {
    const media = getGuideMedia(route, locale);
    assert.ok(media?.hero, route.slug);
    for (const image of [media.hero, media.supporting].filter(Boolean)) {
      assert.ok(existsSync(new URL('../public' + image.src, import.meta.url)), image.src);
      assert.ok(image.alt.length > 5);
    }
  }
  assert.doesNotMatch(read('src/components/guides/GuideArticle.jsx'), /CalendarDays|Clock3|formatDate|article\.readTime/);
  assert.match(read('app/[locale]/[slug]/page.jsx'), /image:.*getGuideMedia/);
});

test('each brand directory renders its entire canonical collection, shopping and guide graph as direct HTML links', () => {
  const Directory = loadSource('src/components/seo/BrandDirectory.jsx', {
    'react/jsx-runtime': jsxRuntime,
    'next/link': ({ href, children }) => React.createElement('a', { href }, children),
    '@/lib/brandCollectionRegistry': { BRAND_COLLECTION_GROUPS, BRAND_DIRECTORY_LINKS },
    '@/lib/locales': locales,
    '@/lib/brandSeoRegistry': { SEO_LANDING_ROUTES: routes },
    '@/lib/watchResearch/articles': { canonicalSeoSlug, getResearchArticle },
    '@/lib/localizedHref': { localizedHref },
  }).default;
  const canonicalTopics = routes.filter(route => canonicalSeoSlug(route, routes) === route.slug);
  for (const brand of Object.values(BRAND_COLLECTION_GROUPS)) {
    const html = renderToStaticMarkup(React.createElement(Directory, { slug: brand.brandSlug }));
    const emitted = [...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
    const links = new Set(emitted.map(match => match[1]));
    assert.equal(links.size, emitted.length, brand.brandName + ' has duplicate links');
    const required = [
      ...brand.collections.map(collection => '/' + brand.pathPrefix + '/' + collection.slug),
      ...canonicalTopics.filter(route => route.brandSlug === brand.brandSlug).map(route => '/' + route.slug),
    ];
    for (const path of required) assert.ok(links.has(path), brand.brandName + ' is missing ' + path);
    for (const [, path, label] of emitted) {
      assert.equal(localizedHref(path), path, 'redirecting href ' + path);
      assert.ok(label.trim());
    }
  }
  assert.equal(renderToStaticMarkup(React.createElement(Directory, { slug: 'unregistered' })), '');
});

test('German brand pages have one server-rendered canonical collection and breadcrumb graph after hydration', async () => {
  const summaries = { seoDescription_de: 'Angebote für Uhren unabhängiger Händler vergleichen.' };
  const BrandPage = loadSource('app/[locale]/brands/[slug]/page.jsx', {
    'react/jsx-runtime': jsxRuntime, 'next/navigation': {},
    '@/components/seo/BrandDirectory': () => null, '@/components/next-pages/BrandRouteClient': () => null,
    '@/lib/browseCopy': browse, '@/components/seo/LocalizedCatalog': () => null,
    '@/lib/base44Server': { getBrandPageData: async () => ({ brand: summaries, products: [], collections: [] }) },
    '@/lib/constants': { BRAND_DATA }, '@/lib/brandCatalogProduct': { brandCatalogProduct: product => product },
    '@/lib/seo': seo, '@/lib/contentIndexing': contentIndexing,
  }).default;
  for (const brand of BRAND_DATA) {
    const html = renderToStaticMarkup(await BrandPage({ params: { locale: 'de', slug: brand.slug } }));
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    assert.equal(scripts.length, 1, brand.slug);
    const [page, breadcrumb] = JSON.parse(scripts[0][1]);
    const target = 'https://24kariv.com/brands/' + brand.slug;
    assert.equal(page['@type'], 'CollectionPage');
    assert.equal(page.inLanguage, 'de');
    assert.equal(page.url, target);
    assert.match(page.description, /keine Angebote/);
    assert.match(html, /Unabhängiger Markenführer/);
    assert.match(html, /href="\/shop"/);
    assert.doesNotMatch(html, /Uhren kaufen/);
    assert.equal(page.about.name, brand.name);
    assert.equal(page.publisher['@id'], 'https://24kariv.com/#organization');
    assert.equal(page.breadcrumb['@id'], breadcrumb['@id']);
    assert.deepEqual(breadcrumb.itemListElement.map(item => item.name), ['Startseite', 'Marken', brand.name]);
    assert.equal(breadcrumb.itemListElement.at(-1).item, target);
  }
  const routeClient = read('src/components/next-pages/BrandRouteClient.jsx');
  const clients = [...routeClient.matchAll(/import\('@\/(page-content\/[^']+)'\)/g)];
  assert.equal(clients.length, BRAND_DATA.length);
  for (const [, path] of clients) {
    assert.doesNotMatch(read('src/' + path + '.jsx'), /application\/ld\+json|document\.head\.appendChild/);
  }
});

test('French and Spanish guide pages expose localized article pages, source links and navigation', async () => {
  const imports = {
    'react/jsx-runtime': jsxRuntime,
    'next/link': ({ href, children }) => React.createElement('a', { href }, children),
    'next/navigation': { notFound() { throw new Error('404'); }, permanentRedirect(path) { throw new Error('308 ' + path); } },
    '@/lib/locales': locales, '@/lib/seo': seo, '@/lib/browseCopy': browse,
    '@/lib/brandSeoRegistry': { SEO_LANDING_ROUTES: routes, getSeoLandingRoute: slug => routes.find(route => route.slug === slug) },
    '@/lib/watchResearch/articles': { canonicalSeoSlug },
    '@/lib/watchResearch/editions': editions,
    '@/lib/watchResearch/media': { getGuideMedia },
    '@/lib/watchResearch/sources': { SOURCES },
    '@/lib/seoProductLinks': { loadCommercialPage: async () => ({ links: [] }) },
    '@/components/shared/MediaImage': ({ src, alt }) => React.createElement('img', { src, alt }),
    '@/components/seo/RelatedProductLinks': () => null,
    '@/components/guides/BrandResearchArticle': () => null,
    '@/components/next-pages/SeoLandingRouteClient': () => null,
  };
  imports['@/components/guides/ResearchSources'] = loadSource('src/components/guides/ResearchSources.jsx', imports);
  const pages = loadSource('app/[locale]/[slug]/page.jsx', imports);
  for (const route of routes.filter(item => item.pageData.isGuide && item.slug === canonicalSeoSlug(item, routes))) {
    for (const locale of ['fr', 'es']) {
      const params = { locale, slug: route.slug };
      const expected = editions.researchEdition(route, locale);
      const html = renderToStaticMarkup(await pages.default({ params }));
      const meta = await pages.generateMetadata({ params });
      const [page, crumbs] = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
      assert.equal(meta.alternates.canonical, locales.languagePath(route.slug, locale));
      assert.equal(page.url, getSiteUrl() + meta.alternates.canonical);
      assert.equal(page.inLanguage, locale);
      assert.equal(page.headline, expected.title);
      assert.equal(page.description, expected.excerpt);
      assert.equal(crumbs.itemListElement.at(-1).item, page.url);
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      assert.ok(html.includes('href="' + locales.languagePath('guides', locale) + '"'));
      assert.ok(html.includes('href="' + locales.languagePath('brands/' + route.brandSlug, locale) + '"'));
      assert.match(html, locale === 'fr' ? /Sources et lectures complémentaires/ : /Fuentes y lecturas recomendadas/);
      assert.ok(expected.sources.length > 0);
      for (const source of expected.sources) assert.ok(html.includes(SOURCES[source].url.replaceAll('&', '&amp;')));
    }
  }
});

test('localized brand directories expose the correct collection, guide, shop and breadcrumb URLs without client hydration', () => {
  const Directory = loadSource('src/components/seo/LocalizedCatalog.jsx', {
    'react/jsx-runtime': jsxRuntime,
    'next/link': ({ href, children }) => React.createElement('a', { href }, children),
    '@/lib/locales': locales, '@/lib/seo': seo, '@/lib/browseCopy': browse,
    '@/lib/brandCollectionRegistry': { BRAND_COLLECTION_GROUPS }, '@/lib/brandSeoRegistry': { SEO_LANDING_ROUTES: routes },
    '@/lib/watchResearch/brands': { BRAND_RESEARCH }, '@/lib/watchResearch/czech': { CZECH_BRAND_PROFILES },
    '@/lib/watchResearch/articles': { canonicalSeoSlug }, '@/lib/watchResearch/editions': editions,
    '@/components/next-pages/LocalizedWatchGrid': () => null, './RelatedProductLinks': () => null,
  }).default;
  for (const brand of Object.values(BRAND_COLLECTION_GROUPS)) {
    for (const locale of ['en', 'cs', 'fr', 'es']) {
      const html = renderToStaticMarkup(React.createElement(Directory, {
        locale, name: brand.brandName, slug: brand.brandSlug, products: [],
      }));
      const [page, crumbs] = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
      assert.equal(page.inLanguage, locale);
      assert.equal(page.url, getSiteUrl() + locales.languagePath('brands/' + brand.brandSlug, locale));
      assert.equal(crumbs.itemListElement.at(-1).item, page.url);
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      const hrefs = new Set([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]));
      for (const link of hrefs) assert.ok(link === '/' + locale || link.startsWith('/' + locale + '/'), link);
      for (const collection of brand.collections) {
        assert.ok(hrefs.has(locales.languagePath(brand.pathPrefix + '/' + collection.slug, locale)));
      }
      for (const guide of routes.filter(item => item.brandSlug === brand.brandSlug && item.pageData.isGuide && item.slug === canonicalSeoSlug(item, routes))) {
        assert.ok(hrefs.has(locales.languagePath(guide.slug, locale)), guide.slug);
      }
      assert.ok(hrefs.has(locales.languagePath('shop?brand=' + encodeURIComponent(brand.brandName), locale)));
    }
  }
});
