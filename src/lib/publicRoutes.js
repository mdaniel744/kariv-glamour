const LANGUAGE = /^\/(de|en|cs|cz|fr|es)(?=\/|$)/i;
const PRIVATE_SECTION = /^\/(?:portal|admin|wishlist)(?:\/|$)/;
const SERVICE = /^\/(?:_next|__clerk|api|guest-order|\.well-known|brand-assets|editorial|fonts|logos|media)(?:\/|$)|^\/(?:sw\.js|favicon\.ico|robots\.txt|sitemap(?:-pages|-products|-content)?\.xml)$/;

export function splitStorefrontPath(pathname) {
  const raw = pathname.match(LANGUAGE)?.[1];
  const language = raw?.toLowerCase();
  const locale = language === 'cz' ? 'cs' : language || 'de';
  const path = pathname.replace(LANGUAGE, '').replace(/\/+$/, '') || '/';
  const canonical = locale === 'de' ? path : '/' + locale + (path === '/' ? '' : path);
  return { path, locale, legacy: pathname !== canonical };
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
  if (/%(?:2f|5c)/i.test(pathname) || /%[0-9a-f]{2}/i.test(path)
    || path.includes('\\') || path.includes('//') || [...path].some(char => char < ' ')) {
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

// Keep this list independent of the large editorial registries in the edge
// bundle. Tests check all registered collection and landing routes against it.
// New route families default to Clerk, including sign-in, checkout and APIs.
const PUBLIC_PAGE = /^\/(?:about|authentication|buyer-protection|customer-service|guides|sell-trade|brands|shop)?$/;
const PUBLIC_DETAIL = /^\/(?:product|brands|guides|watch-guides|dealer-profile|legal|collections)\/[^/]+$/;
const BRAND = 'rolex|patek-philippe|omega|cartier|hublot|breitling|audemars-piguet|grand-seiko|iwc-schaffhausen|jaeger-lecoultre|tag-heuer|tudor|panerai|bvlgari|girard-perregaux';
const BRAND_DETAIL = new RegExp('^/(?:' + BRAND + ')/[^/]+$');
const BRAND_LANDING = new RegExp('^/(?:(?:gebrauchte|welche|was-kostet-eine|vintage|serpenti)-)?(?:' + BRAND + '|bulgari)(?:-[a-z0-9]+)*$');

export function isPublicStorefrontRead(request) {
  const { method, headers, nextUrl: { pathname, searchParams }, cookies } = request;
  if ((method !== 'GET' && method !== 'HEAD') || headers.has('next-action')) return false;
  const { path } = splitStorefrontPath(pathname);
  if (!(PUBLIC_PAGE.test(path) || PUBLIC_DETAIL.test(path)
    || BRAND_DETAIL.test(path) || BRAND_LANDING.test(path))) return false;
  const access = storefrontAccess(pathname);
  if (access.invalid || access.signedIn) return false;
  // A real return from Clerk must still be verified and set its session
  // cookies. Ordinary sessions hydrate via the client-side ClerkProvider.
  if (cookies.has('__clerk_handshake') || cookies.has('__clerk_handshake_nonce')) return false;
  for (const [key, value] of searchParams) {
    if (value && (key.startsWith('__clerk_') || key === '__dev_session')) return false;
  }
  return true;
}

export function preferredHostUrl(requestUrl, hostHeader, forwardedProto) {
  const url = new URL(requestUrl);
  const host = (hostHeader || url.host).toLowerCase();
  if (!/^(?:www\.)?24kariv\.com(?::\d+)?$/.test(host)) return null;
  // nginx supplies the external scheme. Ignore lists and unrecognized values.
  const protocol = /^(?:http|https)$/.test(forwardedProto) ? forwardedProto : url.protocol.slice(0, -1);
  if (!host.startsWith('www.') && protocol !== 'http') return null;
  url.protocol = 'https:';
  url.host = '24kariv.com';
  url.port = '';
  return url;
}
