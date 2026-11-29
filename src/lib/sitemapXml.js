import { getSiteUrl, localeAlternates } from './seo.js';

const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const preamble = '<?xml version="1.0" encoding="UTF-8"?>\n';
export const SITEMAP_FILES = ['sitemap-pages.xml', 'sitemap-products.xml', 'sitemap-content.xml'];

function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function isRouteSegment(value) {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
    && value !== '.' && value !== '..' && !/[%/?#\\]/.test(value)
    && [...value].every((character) => character.charCodeAt(0) >= 32);
}

export function sitemapIndexXml() {
  const children = SITEMAP_FILES.map((name) => `<sitemap><loc>${getSiteUrl()}/${name}</loc></sitemap>`);
  return `${preamble}<sitemapindex xmlns="${namespace}">\n${children.join('\n')}\n</sitemapindex>`;
}

export function sitemapUrlsetXml(records) {
  const entries = new Map();
  for (const { path, locales, lastModified } of records) {
    const links = Object.entries(localeAlternates(path, locales))
      .map(([lang, href]) => [lang, escapeXml(new URL(href, getSiteUrl()).href)]);
    const alternates = links.map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`).join('');
    const timestamp = lastModified && Date.parse(lastModified);
    const lastmod = Number.isFinite(timestamp) ? `<lastmod>${new Date(timestamp).toISOString()}</lastmod>` : '';
    for (const [lang, href] of links) {
      if (lang !== 'x-default') entries.set(href, `<url><loc>${href}</loc>${lastmod}${alternates}</url>`);
    }
  }
  return `${preamble}<urlset xmlns="${namespace}" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...entries.values()].join('\n')}\n</urlset>`;
}

export function xmlResponse(xml) {
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
