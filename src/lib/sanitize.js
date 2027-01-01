// Shared HTML sanitizer for browser-side rendering of translated/rich content.
// Uses DOMPurify with an explicit allowlist to prevent XSS from LLM output.
//
// Covers the rich-text editor's full output set: bold/italic/underline,
// headings, lists, blockquotes, alignment, highlight, links, tables, and
// inline images. Content only ever originates from the admin dashboard's
// own editor (a trusted source, not public user input), but sanitizing
// before dangerouslySetInnerHTML is kept as a baseline regardless.
import createDOMPurify from 'dompurify';
import { localizedHref } from './localizedHref.js';

const ALLOWED_TAGS = [
  'a', 'p', 'br', 'strong', 'em', 'b', 'i', 'u', 'mark', 'ul', 'ol', 'li',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div', 'sup', 'sub',
  'blockquote', 'img',
  'table', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
];

// `style` is allowed only on these tags — text-align on block/cell tags,
// min-width on col/colgroup (table column-resize) — see the sanitize-time
// hook below, which strips it down to nothing else.
const ALIGNABLE_TAGS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'td', 'th', 'col', 'colgroup']);
const SAFE_STYLE_DECLARATIONS = [
  /^text-align:\s*(left|right|center|justify)$/i,
  /^min-width:\s*\d+(?:\.\d+)?(?:px|%|em|rem)$/i,
];
function isSafeStyleValue(value) {
  const declarations = value.trim().replace(/;$/, '').split(';').map((d) => d.trim()).filter(Boolean);
  if (declarations.length === 0) return false;
  return declarations.every((decl) => SAFE_STYLE_DECLARATIONS.some((re) => re.test(decl)));
}

const ALLOWED_ATTR = ['href', 'title', 'src', 'alt', 'width', 'height', 'colspan', 'rowspan', 'style'];

const SANITIZE_CONFIG = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'style', 'link', 'meta', 'base'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onfocus', 'onblur', 'onchange', 'onsubmit'],
  ALLOWED_URI_REGEXP: /^(?:(?:https?):|mailto:|\/(?!\/)|#)/i,
};

function isSafeUri(value) {
  return SANITIZE_CONFIG.ALLOWED_URI_REGEXP.test(value.trim());
}

function escapeAttribute(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

const purifiers = new Map();
function registerDomPurifyHooks(purifier, locale) {

  // `style` only ever carries `text-align` on a fixed set of block tags.
  // `src` must be a real http(s) URL — covers both externally-hosted images
  // (ImageKit) and the platform's own Supabase Storage bucket
  // (store-images, public-read), which serves images over https:// too.
  // This is a scheme check, not a domain allowlist — tighten to a specific
  // host allowlist only if that's ever actually needed.
  purifier.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'href' && node.tagName?.toLowerCase() === 'a' && isSafeUri(data.attrValue)) {
      data.attrValue = localizedHref(data.attrValue.trim(), locale);
    }
    if (data.attrName === 'style') {
      const tag = node.tagName?.toLowerCase();
      if (!ALIGNABLE_TAGS.has(tag) || !isSafeStyleValue(data.attrValue)) {
        data.keepAttr = false;
      }
    }
    if (data.attrName === 'src' && node.tagName?.toLowerCase() === 'img') {
      if (!isSafeUri(data.attrValue)) data.keepAttr = false;
    }
  });
}

// Hand-rolled allowlist parser for the server-render pass (no DOM available
// in Node). Coarser than DOMPurify but only needs to agree with it well
// enough that SSR output doesn't visibly differ from the client re-render.
function sanitizeServerSide(dirty, locale) {
  return dirty
    .replace(/<\s*(script|iframe|object|embed|form|input|style|link|meta|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|form|input|style|link|meta|base)\b[^>]*\/?>/gi, '')
    .replace(/<\s*(\/?)\s*([a-z0-9-]+)\b([^>]*)>/gi, (match, closing, tagName, attrs = '') => {
      const tag = tagName.toLowerCase();
      if (!ALLOWED_TAGS.includes(tag)) return '';

      if (closing) return `</${tag}>`;
      if (tag === 'br') return '<br />';

      const safeAttrs = [];

      if (tag === 'a') {
        // DOMPurify sees a decoded DOM attribute in the browser. Decode query
        // separators once before resolving the URL and re-escaping it for SSR.
        const href = (attrs.match(/\bhref\s*=\s*(['"])(.*?)\1/i)?.[2] || '').replace(/&(?:amp|#38|#x26);/gi, '&');
        const title = attrs.match(/\btitle\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        if (href && isSafeUri(href)) safeAttrs.push(`href="${escapeAttribute(localizedHref(href.trim(), locale))}"`);
        if (title) safeAttrs.push(`title="${escapeAttribute(title)}"`);
      }

      if (tag === 'img') {
        const src = attrs.match(/\bsrc\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        const alt = attrs.match(/\balt\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        const width = attrs.match(/\bwidth\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        const height = attrs.match(/\bheight\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        if (!src || !isSafeUri(src)) return ''; // no src, no image
        safeAttrs.push(`src="${escapeAttribute(src)}"`);
        if (alt) safeAttrs.push(`alt="${escapeAttribute(alt)}"`);
        if (/^\d+$/.test(width)) safeAttrs.push(`width="${width}"`);
        if (/^\d+$/.test(height)) safeAttrs.push(`height="${height}"`);
        return `<img${safeAttrs.length ? ` ${safeAttrs.join(' ')}` : ''} />`;
      }

      if ((tag === 'td' || tag === 'th')) {
        const colspan = attrs.match(/\bcolspan\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        const rowspan = attrs.match(/\browspan\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        if (/^\d+$/.test(colspan)) safeAttrs.push(`colspan="${colspan}"`);
        if (/^\d+$/.test(rowspan)) safeAttrs.push(`rowspan="${rowspan}"`);
      }

      if (ALIGNABLE_TAGS.has(tag)) {
        const style = attrs.match(/\bstyle\s*=\s*(['"])(.*?)\1/i)?.[2] || '';
        if (isSafeStyleValue(style)) safeAttrs.push(`style="${escapeAttribute(style.trim())}"`);
      }

      return `<${tag}${safeAttrs.length ? ` ${safeAttrs.join(' ')}` : ''}>`;
    });
}

/**
 * Sanitize HTML for safe rendering with dangerouslySetInnerHTML.
 * Strips scripts, event handlers, iframes, javascript: URLs, and unsafe styles.
 */
export function sanitizeHtml(dirty, locale = 'de') {
  if (!dirty || typeof dirty !== 'string') return '';

  if (typeof window === 'undefined') {
    return sanitizeServerSide(dirty, locale);
  }

  let purifier = purifiers.get(locale);
  if (!purifier) {
    purifier = createDOMPurify(window);
    registerDomPurifyHooks(purifier, locale);
    purifiers.set(locale, purifier);
  }
  return purifier.sanitize(dirty, SANITIZE_CONFIG);
}

// For one-line previews (inbox list snippets) — plain text, not sanitized
// markup, since a stray <table>/<img> would break a single-line layout.
export function stripHtmlToText(dirty) {
  if (!dirty || typeof dirty !== 'string') return '';
  return dirty.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default sanitizeHtml;
