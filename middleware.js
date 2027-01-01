import { clerkMiddleware, clerkClient } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { storefrontAccess, preferredHostUrl, splitStorefrontPath, isServicePath, isPublicStorefrontRead } from './src/lib/publicRoutes';

const storefront = clerkMiddleware(async (auth, request) => {
  const { pathname, search } = request.nextUrl;

  const { locale } = splitStorefrontPath(pathname);
  const { signedIn, admin, dealer, invalid } = storefrontAccess(pathname);
  if (invalid) return new NextResponse(null, { status: 404 });
  if (signedIn) {
    const { userId } = await auth();
    if (!userId) {
      const login = new URL(locale === 'de' ? '/login' : '/' + locale + '/login', request.url);
      login.searchParams.set('returnTo', pathname + search);
      return NextResponse.redirect(login);
    }
    if (admin || dealer) {
      const client = await clerkClient();
      const { publicMetadata } = await client.users.getUser(userId);
      const role = publicMetadata?.role;
      if ((admin && role !== 'admin' && role !== 'super_admin') || (dealer && role !== 'dealer')) {
        return NextResponse.redirect(new URL('/portal', request.url));
      }
    }
  }
  const headers = new Headers(request.headers);
  headers.set('x-kariv-route', isServicePath(pathname) ? 'service' : locale === 'de' ? 'render' : 'localized');
  return NextResponse.next({ request: { headers } });
});

export default async function middleware(request, event) {
  const { pathname } = request.nextUrl;
  const preferred = preferredHostUrl(request.url, request.headers.get('host'), request.headers.get('x-forwarded-proto'));
  if (preferred) return NextResponse.redirect(preferred, 301);
  if (pathname === '/migration-redirect' || pathname.startsWith('/migration-redirect/')) {
    return new NextResponse(null, { status: 404 });
  }
  const service = isServicePath(pathname);
  if (service && !/^\/api(?:\/|$)/.test(pathname)) {
    const headers = new Headers(request.headers);
    headers.set('x-kariv-route', 'service');
    return NextResponse.next({ request: { headers } });
  }
  const { path, locale, legacy } = splitStorefrontPath(pathname);
  if (!service && storefrontAccess(pathname).invalid) return new NextResponse(null, { status: 404 });
  if (!service && locale !== 'de' && /^\/(?:portal|admin)(?:\/|$)/.test(path)) {
    const destination = request.nextUrl.clone();
    destination.pathname = path;
    return NextResponse.redirect(destination, 308);
  }
  if (!service && legacy) {
    // The Node handler resolves the original slug against eligible records.
    // A header provided by the caller can never supply the path or origin.
    const headers = new Headers(request.headers);
    headers.set('x-kariv-legacy-path', path);
    headers.set('x-kariv-legacy-locale', locale);
    headers.delete('x-kariv-legacy-origin');
    headers.set('x-kariv-route', 'legacy');
    return NextResponse.next({ request: { headers } });
  }
  // Clerk can issue a handshake redirect before its callback runs. Public
  // catalogue reads must be routed here for every visitor, before Clerk.
  // Mutations (including Server Actions on the same URL) still use Clerk.
  if (isPublicStorefrontRead(request)) {
    const headers = new Headers(request.headers);
    for (const key of Array.from(headers.keys())) {
      if (key.startsWith('x-clerk-')) headers.delete(key);
    }
    headers.delete('x-kariv-legacy-path');
    headers.delete('x-kariv-legacy-origin');
    headers.delete('x-kariv-legacy-locale');
    headers.set('x-kariv-route', locale === 'de' ? 'render' : 'localized');
    return NextResponse.next({ request: { headers } });
  }
  const result = await storefront(request, event);
  // Clerk transports verified auth headers on a same-URL rewrite. Resume
  // routing with those headers intact so Next can use a local beforeFiles
  // rewrite even behind a proxy or on an IPv4 loopback address.
  const rewrite = result.headers.get('x-middleware-rewrite');
  if (rewrite && new URL(rewrite).href === new URL(request.url).href) {
    result.headers.delete('x-middleware-rewrite');
    result.headers.set('x-middleware-next', '1');
  }
  return result;
}

export const config = {
  matcher: ['/:path*'],
};
