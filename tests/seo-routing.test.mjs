import test from 'node:test';
import assert from 'node:assert/strict';
import { isSignedInPath, preferredHostUrl, splitStorefrontPath, isServicePath, storefrontAccess } from '../src/lib/publicRoutes.js';
import { shopCardProduct } from '../src/lib/shopCardProduct.js';
import { matchesBrandIdentity } from '../src/lib/seoProductIdentity.js';
import { brandCatalogProduct } from '../src/lib/brandCatalogProduct.js';
import { resolveLegacyDestination, migrationLocation } from '../src/lib/legacyStorefront.js';
import { productSlug } from '../src/lib/slug.js';
import nextConfig from '../next.config.mjs';

test('only whole private route segments require sign-in', () => {
  for (const locale of ['en', 'de', 'cs']) {
    for (const section of ['portal', 'admin', 'wishlist']) {
      assert.equal(isSignedInPath(`/${locale}/${section}`), true);
      assert.equal(isSignedInPath(`/${locale}/${section}/example`), true);
    }
    for (const section of ['cart', 'checkout', 'guest-order']) {
      assert.equal(isSignedInPath(`/${locale}/${section}`), false);
      assert.equal(isSignedInPath(`/${locale}/${section}/example`), false);
    }
    assert.equal(isSignedInPath(`/${locale}/cartier-panthere-kaufen`), false);
    assert.equal(isSignedInPath(`/${locale}/cartier/tank-francaise`), false);
    assert.equal(isSignedInPath(`/${locale}/brands/cartier`), false);
    assert.equal(isSignedInPath(`/${locale}/cartography`), false);
  }
  assert.ok(storefrontAccess('/%61dmin/products').admin);
  assert.ok(storefrontAccess('/portal/%73ales').dealer);
  assert.ok(storefrontAccess('/portal%2Flistings').invalid);
  assert.equal(isSignedInPath('/cart'), false);
  assert.equal(isServicePath('/guest-order/test-order'), true);
  assert.equal(isServicePath('/guest-orders-about'), false);
  assert.equal(isSignedInPath('/admin/products'), true);
  assert.equal(isSignedInPath('/cartier/tank'), false);
});

test('www host redirects to the preferred HTTPS host without losing path or query', async () => {
  assert.equal(
    preferredHostUrl('https://www.24kariv.com/cs/brands/rolex?sort=price').href,
    'https://24kariv.com/cs/brands/rolex?sort=price',
  );
  assert.equal(
    preferredHostUrl('http://localhost:5511/en/shop?page=2', 'www.24kariv.com').href,
    'https://24kariv.com/en/shop?page=2',
  );
  assert.equal(preferredHostUrl('https://24kariv.com/en/shop'), null);
  assert.equal(preferredHostUrl('http://localhost:5511/en/shop', 'localhost:5511'), null);
  for (const path of ['/checkout?country=DE', '/legal/impressum', '/_next/static/test.js', '/api/contact', '/__clerk/example', '/robots.txt']) {
    assert.equal(preferredHostUrl('http://localhost:3002' + path, '24kariv.com', 'http').href, 'https://24kariv.com' + path);
    assert.equal(preferredHostUrl('http://localhost:3002' + path, '24kariv.com', 'https'), null);
  }
  assert.equal(preferredHostUrl('http://localhost:5511/shop', 'staging.example', 'http'), null);
  assert.equal(
    preferredHostUrl('http://localhost:5511/sitemap.xml', 'www.24kariv.com').href,
    'https://24kariv.com/sitemap.xml',
  );
  const rules = await nextConfig.redirects();
  assert.ok(rules.every(rule => rule.permanent === true || rule.statusCode === 301));
  assert.equal(rules[0].source, '/:path*');
  assert.equal(rules[0].statusCode, 301);
  assert.ok(rules.some(rule => rule.destination === '/guest-order/:path*' && rule.permanent));
  assert.deepEqual(rules[0].has[1], { type: 'header', key: 'x-forwarded-proto', value: 'http' });
  const alias = rules.find(rule => rule.source === '/gebrauchte-rolex-uhren' && rule.has);
  assert.ok(new RegExp('^' + alias.has[0].value + '$').test('www.24kariv.com'));
  assert.equal(alias.destination, 'https://24kariv.com/rolex-gebraucht-kaufen');
});

test('historical language, host and slug aliases resolve to the equivalent canonical destination', async () => {
  const active = { id: 'id-qa', slug_de: 'uhr', slug: 'watch', isPublished: true };
  const data = { getProductBySlug: async slug => slug === 'watch' ? active : null };
  for (const prefix of ['/de', '/en', '/cs', '/cz']) {
    assert.deepEqual(splitStorefrontPath(prefix + '/product/watch/'), { legacy: true, locale: prefix === '/cz' ? 'cs' : prefix.slice(1), path: '/product/watch' });
    assert.equal(await resolveLegacyDestination(splitStorefrontPath(prefix).path, data), '/');
  }
  assert.equal(await resolveLegacyDestination('/product/watch', data), '/product/uhr');
  assert.equal(await resolveLegacyDestination('/product/missing', data), null);
  assert.equal(await resolveLegacyDestination('/product/watch', { getProductBySlug: async () => ({ ...active, isPublished: false }) }), null);
  await assert.rejects(resolveLegacyDestination('/product/watch', { getProductBySlug: async () => { throw new Error('outage'); } }));
  for (const invalid of ['/invalid-page', '/product/%2F%2Fexample.com', '/de/brands/rolex', '/api/internal', '/portfolio/private']) {
    assert.equal(await resolveLegacyDestination(invalid, data), null);
  }
  assert.equal(await resolveLegacyDestination('/brands/rolex', data), '/brands/rolex');
  assert.equal(await resolveLegacyDestination('/gebrauchte-rolex-uhren', data), '/rolex-gebraucht-kaufen');
  assert.equal(await resolveLegacyDestination('/watch-guides/service-history', data), '/guides/how-to-safely-buy-a-pre-owned-luxury-watch#condition-service');
  const alias = await resolveLegacyDestination('/mens-watches', data);
  assert.equal(migrationLocation(alias, new URLSearchParams('gender=Other&a=1&a=2'), 'https://24kariv.com'), 'https://24kariv.com/shop?gender=Men&a=1&a=2');
  assert.equal(migrationLocation('/brands/rolex', new URLSearchParams(), ''), '/brands/rolex');
  assert.equal(productSlug({ slug_de: 'bad/slug', slug: 'valid', id: '123' }), 'valid');
  assert.equal(productSlug({ productTitle: 'Editable name', id: '123' }), '123');
});

test('service paths remain outside the German storefront rewrite', () => {
  for (const path of ['/api/contact', '/api/internal/dealer-role-sync', '/robots.txt', '/sitemap-products.xml', '/fonts/font.woff2', '/sw.js']) assert.ok(isServicePath(path));
  for (const path of ['/de/api/contact', '/product/watch.ref99', '/shop']) assert.equal(isServicePath(path), false);
});

test('server-rendered shop cards retain visible details without serializing descriptions', () => {
  const card = shopCardProduct({
    id: 'watch-1',
    slug: 'rolex-submariner',
    productTitle: 'Rolex Submariner',
    productTitle_de: 'Rolex Submariner Uhr',
    featuredImage: '/watch.jpg',
    productImages: ['/watch.jpg', '/watch-side.jpg'],
    price: 9500,
    currency: 'EUR',
    productDescription: 'A long English description',
    productDescription_de: 'Eine lange deutsche Beschreibung',
  });
  assert.equal(card.slug, 'rolex-submariner');
  assert.equal(card.productTitle_de, 'Rolex Submariner Uhr');
  assert.deepEqual(card.productImages, ['/watch.jpg', '/watch-side.jpg']);
  assert.equal(card.price, 9500);
  assert.equal(card.productDescription, undefined);
  assert.equal(card.productDescription_de, undefined);
});

test('related product links reject legacy watches assigned to the wrong brand', () => {
  assert.equal(matchesBrandIdentity({ productTitle: 'Breitling Top Time', slug: 'breitling-top-time' }, 'Audemars Piguet'), false);
  assert.equal(matchesBrandIdentity({ productTitle: 'Audemars Piguet Royal Oak', slug: 'audemars-piguet-royal-oak' }, 'Audemars Piguet'), true);
  assert.equal(matchesBrandIdentity({ productTitle: 'IWC Portugieser' }, 'IWC Schaffhausen'), true);
  assert.equal(matchesBrandIdentity({ productTitle: 'Bulgari Serpenti' }, 'Bvlgari'), true);
});

test('brand catalog keeps filters and galleries while omitting unused long copy', () => {
  const original = {
    id: 'watch-2', brand: 'Rolex', collection: 'Submariner',
    caseMaterial: 'Steel', productImages: ['/front.jpg', '/back.jpg'],
    productDescription: 'Long product-page copy', imageDescriptions: ['Front', 'Back'],
  };
  const summary = brandCatalogProduct(original);
  assert.equal(summary.caseMaterial, 'Steel');
  assert.deepEqual(summary.productImages, ['/front.jpg', '/back.jpg']);
  assert.equal(summary.productDescription, undefined);
  assert.equal(summary.imageDescriptions, undefined);
  assert.equal(original.productDescription, 'Long product-page copy');
});
