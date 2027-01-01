/**
 * Safe returnTo URL handling for auth pages.
 * Prevents open redirects by validating returnTo is a same-origin relative URL.
 */

import { localizedHref } from './localizedHref.js';

export function getSafeReturnUrl(returnTo = null, fallback = '/') {
  if (!returnTo || typeof returnTo !== 'string') return fallback;

  const trimmed = returnTo.trim();

  // Only allow relative URLs (start with /)
  if (!trimmed.startsWith('/')) return fallback;

  // Prevent protocol-based redirects (//example.com)
  if (trimmed.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(trimmed)) return fallback;

  const tag = trimmed.match(/^\/(en|cs|cz|fr|es)(?=\/|[?#]|$)/i)?.[1].toLowerCase();
  const path = localizedHref(trimmed, tag === 'cz' ? 'cs' : tag);
  return path.startsWith('/') && !path.startsWith('//') ? path : fallback;
}

export function getReturnUrl() {
  const params = new URLSearchParams(window.location.search);
  return getSafeReturnUrl(params.get('returnTo'));
}