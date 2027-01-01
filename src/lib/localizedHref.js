import { languagePath, DEFAULT_LOCALE } from './locales.js';
import aliases from '../data/storefront-link-aliases.json' with { type: 'json' };

// Stored menus and rich text can still contain the former language-prefixed URLs.
const LEGACY_PREFIX = /^\/(?:de|en|cs|cz|fr|es)(?=\/|[?#]|$)\/?/i;
const KARIV_ORIGIN = /^(?:https?:)?\/\/(?:www\.)?24kariv\.com(?=\/|[?#]|$)/i;

function internalTarget(path) {
  if (typeof path !== 'string' || !path) return path;
  if (/[\\\u0000-\u001f\u007f]/.test(path)) return '#';
  const internal = path.replace(KARIV_ORIGIN, '');
  if (internal !== path) return internalTarget('/' + internal.replace(/^\/+/, ''));
  if (/^(?:https?:|mailto:|tel:|\/\/|[?#])/i.test(path)) return path;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return '#';
  const rooted = path.startsWith('/') ? path : '/' + path;
  // Collapsing extra slashes after an old locale must never create a network URL.
  const clean = rooted.replace(LEGACY_PREFIX, '/').replace(/^\/{2,}/, '/');
  const pathname = clean.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  if (pathname === '/&' || pathname === '/$') return '#';
  if (/^\/(?:mailto:|tel:)/i.test(clean)) return clean.slice(1);
  if (!Object.hasOwn(aliases, pathname)) return clean;
  const original = new URL(clean, 'https://24kariv.com');
  const target = new URL(aliases[pathname], original.origin);
  const fixed = new Set(target.searchParams.keys());
  for (const [key, value] of original.searchParams) {
    if (!fixed.has(key)) target.searchParams.append(key, value);
  }
  return target.pathname + target.search + (original.hash || target.hash);
}

export function localizedHref(path, locale = DEFAULT_LOCALE) {
  const target = internalTarget(path);
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) return target;
  if (/^\/(?:api|_next|guest-order|admin|portal|sw\.js|robots\.txt|sitemap(?:-\w+)?\.xml|media|logos|brand-assets|fonts|editorial)(?:[/?#]|$)/.test(target)) return target;
  return languagePath(target, locale);
}
