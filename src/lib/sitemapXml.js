import { DEFAULT_LOCALE, getSiteUrl } from './seo.js';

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
    if (locales && !locales.includes(DEFAULT_LOCALE)) continue;
    const href = escapeXml(new URL('/' + path.replace(/^\/+/, ''), getSiteUrl()).href);
    const timestamp = lastModified && Date.parse(lastModified);
    const lastmod = Number.isFinite(timestamp) ? `<lastmod>${new Date(timestamp).toISOString()}</lastmod>` : '';
    entries.set(href, `<url><loc>${href}</loc>${lastmod}</url>`);
  }
  return `${preamble}<urlset xmlns="${namespace}">\n${[...entries.values()].join('\n')}\n</urlset>`;
}

export function xmlResponse(xml) {
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
