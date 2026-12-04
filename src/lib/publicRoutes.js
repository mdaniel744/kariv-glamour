const LEGACY_LOCALE = /^\/(?:de|en|cs|cz)(?=\/|$)/i;
const PRIVATE_SECTION = /^\/(?:portal|admin|cart|wishlist|checkout)(?:\/|$)/;
const SERVICE = /^\/(?:api|\.well-known|brand-assets|editorial|fonts|logos|media)(?:\/|$)|^\/(?:sw\.js|favicon\.ico|robots\.txt|sitemap(?:-pages|-products|-content)?\.xml)$/;

export function splitStorefrontPath(pathname) {
  const legacy = LEGACY_LOCALE.test(pathname);
  const path = pathname.replace(LEGACY_LOCALE, '').replace(/\/+$/, '') || '/';
  return { path, legacy };
}

export function storefrontAccess(pathname) {
  let path;
  try {
    path = splitStorefrontPath(decodeURIComponent(pathname)).path;
  } catch {
    return { invalid: true };
  }
  // Next can decode static segments while matching a route. Apply role checks
  // to the same decoded segment names and reject ambiguous separators.
  if (/%(?:2f|5c)/i.test(pathname) || path.includes('\\') || [...path].some(char => char < ' ')) {
    return { invalid: true };
  }
  return {
    signedIn: PRIVATE_SECTION.test(path),
    admin: /^\/admin(?:\/|$)/.test(path),
    dealer: /^\/portal\/(?:listings|sales(?:-inquiries|-messages)?)(?:\/|$)/.test(path),
  };
}

export function isSignedInPath(pathname) {
  return Boolean(storefrontAccess(pathname).signedIn);
}

export function isServicePath(pathname) {
  return SERVICE.test(pathname);
}

export function preferredHostUrl(requestUrl, hostHeader, forwardedProto) {
  const url = new URL(requestUrl);
  const host = (hostHeader || url.host).toLowerCase().split(':')[0];
  const protocol = forwardedProto?.split(',')[0].trim().toLowerCase() || url.protocol.slice(0, -1);
  if (host !== 'www.24kariv.com' && !(host === '24kariv.com' && protocol === 'http')) return null;
  url.protocol = 'https:';
  url.host = '24kariv.com';
  url.port = '';
  return url;
}
