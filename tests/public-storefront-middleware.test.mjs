import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import { NextRequest, NextResponse } from 'next/server.js';
import * as routes from '../src/lib/publicRoutes.js';
import { BRAND_COLLECTION_ROUTES } from '../src/lib/brandCollectionRegistry.js';
import { SEO_LANDING_ROUTES } from '../src/lib/brandSeoRegistry.js';

// Run the production middleware with Next's real request/response classes.
// Stub the two Clerk entry points so tests never need keys or network calls.
const source = readFileSync(new URL('../middleware.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '').replace('export default ', '').replace('export const config', 'const config');
const makeMiddleware = compileFunction(source + '\nreturn middleware;', [
  'clerkMiddleware', 'clerkClient', 'NextResponse', ...Object.keys(routes),
]);

async function visit(path, { method = 'GET', headers = {}, role, handshake = false } = {}) {
  let authenticated = false;
  const clerkMiddleware = callback => async request => {
    authenticated = true;
    // Clerk can redirect before it ever invokes the middleware callback.
    if (handshake) return NextResponse.redirect('https://accounts.example.com/handshake');
    const result = await callback(async () => ({ userId: role ? 'user_123' : null }), request);
    if (result.status === 200) {
      result.headers.set('x-middleware-rewrite', request.url);
      result.headers.set('x-middleware-request-x-clerk-auth-status', role ? 'signed-in' : 'signed-out');
    }
    return result;
  };
  const clerkClient = async () => ({ users: { getUser: async id => {
    assert.equal(id, 'user_123');
    return { publicMetadata: { role } };
  } } });
  const middleware = makeMiddleware(clerkMiddleware, clerkClient, NextResponse, ...Object.values(routes));
  const request = new NextRequest('https://24kariv.com' + path, {
    method, headers: { accept: 'text/html', 'sec-fetch-dest': 'document', ...headers },
  });
  const response = await middleware(request, {});
  const forwarded = key => response.headers.get('x-middleware-request-' + key);
  return { response, authenticated, forwarded };
}

test('public GET and HEAD render before Clerk for every user agent and existing session', async () => {
  const publicPaths = ['/', '/about', '/authentication', '/buyer-protection', '/customer-service',
    '/sell-trade', '/guides', '/guides/watch', '/watch-guides/watch', '/brands', '/brands/rolex',
    '/shop?page=2&sort=price', '/shop?_rsc=example', '/product/watch.ref99?utm_campaign=example',
    '/product/gr%C3%BCn', '/collections/steel', '/dealer-profile/dealer', '/legal/impressum'];
  for (const method of ['GET', 'HEAD']) {
    for (const path of publicPaths) {
      for (const headers of [{ 'user-agent': 'Googlebot' }, { 'user-agent': 'Mozilla/5.0', cookie: '__session=session; __client_uat=1' }]) {
        const result = await visit(path, { method, headers, handshake: true });
        assert.equal(result.authenticated, false, path);
        assert.equal(result.response.status, 200, path);
        assert.equal(result.forwarded('x-kariv-route'), 'render', path);
        assert.equal(result.forwarded('cookie'), headers.cookie || null);
      }
    }
  }
});

test('all registered SEO landing pages and brand collections avoid session negotiation', () => {
  const paths = [
    ...SEO_LANDING_ROUTES.map(({ slug }) => '/' + slug),
    ...BRAND_COLLECTION_ROUTES.map(({ pathPrefix, collection }) => '/' + pathPrefix + '/' + collection.slug),
  ];
  for (const path of paths) {
    const request = new NextRequest('https://24kariv.com' + path);
    assert.equal(routes.isPublicStorefrontRead(request), true, path);
  }
});

test('a public render never trusts caller-supplied identity or migration headers', async () => {
  const { forwarded } = await visit('/shop', { headers: {
    'x-clerk-auth-status': 'signed-in', 'x-clerk-auth-token': 'unverified',
    'x-kariv-route': 'legacy', 'x-kariv-legacy-path': '/admin', 'x-kariv-legacy-origin': 'https://example.com',
  } });
  assert.equal(forwarded('x-kariv-route'), 'render');
  for (const key of ['x-clerk-auth-status', 'x-clerk-auth-token', 'x-kariv-legacy-origin', 'x-kariv-legacy-path']) {
    assert.equal(forwarded(key), null);
  }
});

test('Clerk retains auth callbacks, active handshake cookies, checkout, APIs and Server Actions', async () => {
  for (const path of ['/login', '/register', '/sso-callback', '/forgot-password', '/reset-password',
    '/cart', '/checkout/watch', '/api/contact', '/unknown', '/shop?__clerk_handshake=x',
    '/?__clerk_handshake_nonce=1', '/product/watch?__clerk_ticket=t', '/?__clerk_synced=true',
    '/?__dev_session=s', '/?__clerk_db_jwt=token']) {
    const result = await visit(path, { handshake: true });
    assert.equal(result.authenticated, true, path);
    assert.equal(result.response.status, 307, path);
  }
  for (const headers of [{ cookie: '__clerk_handshake=token' }, { cookie: '__clerk_handshake_nonce=1' },
    { 'next-action': 'action' }]) {
    assert.equal((await visit('/shop', { headers })).authenticated, true);
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const result = await visit('/product/watch', { method, role: 'buyer', headers: { 'next-action': 'action' } });
    assert.equal(result.authenticated, true);
    assert.equal(result.forwarded('x-clerk-auth-status'), 'signed-in');
    assert.equal(result.response.headers.has('x-middleware-rewrite'), false);
    assert.equal(result.response.headers.get('x-middleware-next'), '1');
  }
  assert.equal((await visit('/', { method: 'POST' })).authenticated, true);
});

test('private reads and actions enforce sign-in, decoded segments and exact roles', async () => {
  for (const method of ['GET', 'HEAD', 'POST']) {
    for (const path of ['/admin', '/%61dmin/products', '/portal', '/%70ortal/orders', '/wishlist', '/%77ishlist']) {
      const result = await visit(path + '?page=2', { method });
      assert.equal(result.authenticated, true, path);
      const location = new URL(result.response.headers.get('location'));
      assert.equal(location.pathname, '/login');
      assert.equal(location.searchParams.get('returnTo'), path + '?page=2');
    }
    for (const path of ['/admin/products', '/%61dmin/products', '/portal/%73ales', '/portal/listings/abc',
      '/portal/sales-inquiries', '/portal/sales-messages']) {
      for (const role of ['buyer', 'admin', 'super_admin', 'dealer']) {
        const result = await visit(path, { method, role });
        const allowed = path.startsWith('/portal') ? role === 'dealer' : ['admin', 'super_admin'].includes(role);
        assert.equal(result.response.status, allowed ? 200 : 307, path + ' ' + role);
        if (!allowed) assert.equal(new URL(result.response.headers.get('location')).pathname, '/portal');
      }
    }
  }
  for (const path of ['/portal%2Flistings', '/portal%5Csales', '/%2561dmin', '/product/a%2fb', '/product/a%252fb', '/product/%']) {
    assert.equal((await visit(path, { role: 'buyer' })).response.status, 404, path);
  }
});

test('canonical host and legacy redirects still run before public rendering', async () => {
  const host = await visit('/shop?brand=rolex', { headers: { host: 'www.24kariv.com' } });
  assert.equal(host.response.status, 301);
  assert.equal(host.response.headers.get('location'), 'https://24kariv.com/shop?brand=rolex');
  for (const method of ['GET', 'POST']) {
    const result = await visit('/en/product/watch/?utm_source=old', { method });
    assert.equal(result.forwarded('x-kariv-route'), 'legacy');
    assert.equal(result.forwarded('x-kariv-legacy-path'), '/product/watch');
  }
  for (const path of ['/guest-order/token', '/robots.txt', '/sitemap-products.xml', '/_next/static/app.js']) {
    assert.equal((await visit(path)).forwarded('x-kariv-route'), 'service');
  }
  assert.equal((await visit('/migration-redirect')).response.status, 404);
});

test('canonical translated pages skip handshakes, aliases redirect and private actions keep Clerk', async () => {
  for (const locale of ['en', 'cs', 'fr', 'es']) {
    for (const suffix of ['', '/shop', '/product/watch', '/brands/rolex', '/guides/test']) {
      const { response, authenticated, forwarded } = await visit('/' + locale + suffix, { handshake: true });
      assert.equal(response.status, 200);
      assert.equal(authenticated, false);
      assert.equal(forwarded('x-kariv-route'), 'localized');
    }
    assert.ok((await visit('/' + locale + '/checkout/watch', { method: 'POST' })).authenticated);
  }
  const { forwarded } = await visit('/cz/shop');
  assert.equal(forwarded('x-kariv-legacy-locale'), 'cs');
  assert.equal(forwarded('x-kariv-legacy-path'), '/shop');
});
