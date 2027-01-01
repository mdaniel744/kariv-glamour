import { languageUrls } from './locales.js';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, getSiteUrl } from './seo.js';

const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const preamble = '<?xml version="1.0" encoding="UTF-8"?>\n';
export const SITEMAP_FILES = ['sitemap-pages.xml', 'sitemap-products.xml', 'sitemap-content.xml'];

function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export { isRouteSegment } from './slug.js';

export function sitemapIndexXml() {
  const children = SITEMAP_FILES.map((name) => `<sitemap><loc>${getSiteUrl()}/${name}</loc></sitemap>`);
  return `${preamble}<sitemapindex xmlns="${namespace}">\n${children.join('\n')}\n</sitemapindex>`;
}

export function sitemapUrlsetXml(records) {
  const entries = new Map();
  for (const { path, locales, lastModified } of records) {
    const available = locales || SUPPORTED_LOCALES;
    if (!available.includes(DEFAULT_LOCALE)) continue;
    const links = Object.entries(languageUrls(path, available)).map(([tag, route]) =>
      [tag, escapeXml(new URL(route, getSiteUrl()).href)]);
    const alternates = available.length < 2 ? '' : links.map(([tag, href]) =>
      '<xhtml:link rel="alternate" hreflang="' + tag + '" href="' + href + '"/>').join('');
    const timestamp = lastModified && Date.parse(lastModified);
    const lastmod = Number.isFinite(timestamp) ? '<lastmod>' + new Date(timestamp).toISOString() + '</lastmod>' : '';
    for (const [tag, href] of links) {
      if (tag !== 'x-default') entries.set(href, '<url><loc>' + href + '</loc>' + lastmod + alternates + '</url>');
    }
  }
  return `${preamble}<urlset xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns="${namespace}">\n${[...entries.values()].join('\n')}\n</urlset>`;
}

export function xmlResponse(xml) {
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
