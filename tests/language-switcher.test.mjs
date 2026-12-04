import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localizedHref } from '../src/lib/localizedHref.js';
import { getSafeReturnUrl } from '../src/lib/authRedirect.js';
import { sanitizeHtml } from '../src/lib/sanitize.js';
import aliases from '../src/data/storefront-link-aliases.json' with { type: 'json' };
import { storefrontLinkAliases } from '../scripts/storefront-link-aliases.mjs';

test('German navigation is independent of saved or browser language', () => {
  const navbar = readFileSync(new URL('../src/components/layout/Navbar.jsx', import.meta.url), 'utf8');
  const provider = readFileSync(new URL('../src/lib/languageContext.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(navbar, /LanguageSwitcher/);
  assert.doesNotMatch(provider, /navigator.language|localStorage|setLocale/);
  for (const prefix of ['de', 'en', 'cs', 'cz']) {
    assert.equal(localizedHref('/' + prefix), '/');
    assert.equal(localizedHref('/' + prefix + '?utm_source=test'), '/?utm_source=test');
    assert.equal(localizedHref('/' + prefix + '/shop?page=2#listings'), '/shop?page=2#listings');
    assert.equal(localizedHref('https://24kariv.com/' + prefix + '/shop'), '/shop');
  }
  for (const path of ['/dealer-profile/a', '/enamel', '/shop', '#details', '?sort=newest',
    'mailto:info@24kariv.com', 'https://example.org/de/shop', 'https://24kariv.com.example/de/shop']) {
    assert.equal(localizedHref(path), path);
  }
});

test('old sign-in return paths preserve checkout details and remain on the storefront', () => {
  assert.equal(getSafeReturnUrl('/cs/checkout/watch?ref=order#address'), '/checkout/watch?ref=order#address');
  assert.equal(getSafeReturnUrl('/en/admin/orders/one'), '/admin/orders/one');
  assert.equal(getSafeReturnUrl('//elsewhere.invalid/'), '/');
  assert.equal(getSafeReturnUrl('/de//elsewhere.invalid/'), '/elsewhere.invalid/');
  assert.equal(getSafeReturnUrl('/\\elsewhere.invalid'), '/');
});

test('server-rendered rich text emits the direct internal path and preserves external source links', () => {
  const html = sanitizeHtml('<p><a href="https://www.24kariv.com/de/product/watch#specs">Uhr</a> <a href="https://brand.example/de/info">Marke</a></p>');
  assert.match(html, /href="\/product\/watch#specs"/);
  assert.match(html, /href="https:\/\/brand.example\/de\/info"/);
});

test('CMS and navigation aliases agree with the current guide, collection and SEO routes', () => {
  assert.deepEqual(aliases, storefrontLinkAliases(), 'Refresh with node scripts/storefront-link-aliases.mjs');
  for (const [old, target] of Object.entries(aliases)) {
    assert.equal(localizedHref(old), target);
    assert.equal(localizedHref(target), target, old + ' must resolve in one step');
  }
  assert.equal(localizedHref('//24kariv.com/de/omega/watchmaking'), '/omega-co-axial-guide');
  assert.equal(localizedHref('/cz/collections/annual-calendar-watches?search=old&utm=a&utm=b#items'),
    '/shop?search=annual+calendar&utm=a&utm=b#items');
  assert.equal(localizedHref('/de/watch-guides/dive-watch-care'),
    '/guides/how-to-safely-buy-a-pre-owned-luxury-watch#condition-service');
  const stored = '<p><a href="https://24kariv.com/de/omega/story">Omega</a></p>';
  assert.equal(sanitizeHtml(stored), '<p><a href="/omega-story">Omega</a></p>');
  assert.equal(sanitizeHtml('<a href="/de/mens-watches?utm=a&amp;ref=b">Uhren</a>'),
    '<a href="/shop?gender=Men&amp;utm=a&amp;ref=b">Uhren</a>');
});
