import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { SUPPORTED_LOCALES } from '../src/lib/locales.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import { getSafeReturnUrl } from '../src/lib/authRedirect.js';
import { sanitizeHtml } from '../src/lib/sanitize.js';
import aliases from '../src/data/storefront-link-aliases.json' with { type: 'json' };
import { storefrontLinkAliases } from '../scripts/storefront-link-aliases.mjs';

function switcherMarkup(locale, pathname, search = '') {
  const source = readFileSync(new URL('../src/components/LanguageSwitcher.jsx', import.meta.url), 'utf8');
  const modules = {
    react: React,
    'lucide-react': { Check: () => null, ChevronDown: () => null },
    'next/navigation': { usePathname: () => pathname, useSearchParams: () => new URLSearchParams(search) },
    '@/lib/languageContext': { useLanguage: () => ({ locale }) },
    '@/lib/localizedHref': { localizedHref },
    '@/lib/locales': { SUPPORTED_LOCALES },
  };
  const { outputText } = ts.transpileModule(source, {
    fileName: 'LanguageSwitcher.jsx',
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const component = {};
  compileFunction(outputText, ['require', 'exports'])(key => modules[key], component);
  return renderToStaticMarkup(React.createElement(component.default));
}

test('language menu has five direct server-rendered links to the equivalent page before interaction', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const path = localizedHref('/product/watch-124060', locale);
    const html = switcherMarkup(locale, path);
    assert.match(html, /<details[^>]*><summary/);
    assert.equal(html.match(/<a /g)?.length, 5);
    assert.equal(html.match(/aria-current="page"/g)?.length, 1);
    for (const language of SUPPORTED_LOCALES) {
      assert.ok(html.includes('href="' + (language === 'de' ? '' : '/' + language) + '/product/watch-124060"'));
      assert.ok(html.toLowerCase().includes('hreflang="' + language + '"'));
    }
    for (const name of ['Deutsch', 'English', 'Čeština', 'Français', 'Español']) assert.ok(html.includes(name));
    assert.ok(!html.includes('href="/cz/') && !html.includes('href="/de/'));
  }
});

test('the active language and every option show their own accessible flag design', () => {
  const colors = { de: '#FFCE00', en: '#012169', cs: '#11457E', fr: '#002654', es: '#F1BF00' };
  for (const locale of SUPPORTED_LOCALES) {
    const html = switcherMarkup(locale, '/shop');
    const trigger = html.match(/<summary.*?<\/summary>/)[0];
    assert.ok(trigger.includes('data-flag="' + locale + '"'));
    assert.ok(trigger.includes('aria-label='));
    assert.equal(html.match(/data-flag=/g)?.length, 6);
    for (const lang of SUPPORTED_LOCALES) {
      const option = html.match(/<a .*?<\/a>/g).find(row => row.includes('lang="' + lang + '"'));
      assert.ok(option.includes('data-flag="' + lang + '"') && option.includes(colors[lang]));
      assert.ok(option.includes('aria-hidden="true"'));
      assert.equal(option.includes('aria-current="page"'), lang === locale);
    }
  }
});

test('switching language keeps repeated shop filters and pagination while dropping internal state', () => {
  const html = switcherMarkup('fr', '/fr/shop', 'brand=Omega&brand=Rolex&page=2&_rsc=foo&__clerk_handshake=private');
  assert.ok(html.includes('href="/es/shop?brand=Omega&amp;brand=Rolex&amp;page=2"'));
  assert.ok(html.includes('href="/shop?brand=Omega&amp;brand=Rolex&amp;page=2"'));
  assert.doesNotMatch(html, /private|_rsc|clerk_handshake/);
  assert.equal(localizedHref('/fr/customer-service#faq', 'cs'), '/cs/customer-service#faq');
  assert.equal(localizedHref('/de/shop', 'en'), localizedHref('/shop', 'en'));
  assert.ok(switcherMarkup('de', '/de').includes('href="/fr"'));
});

test('the URL selects a language without overriding visitor choices using browser settings', () => {
  const navbar = readFileSync(new URL('../src/components/layout/Navbar.jsx', import.meta.url), 'utf8');
  const provider = readFileSync(new URL('../src/lib/languageContext.jsx', import.meta.url), 'utf8');
  assert.match(navbar, /<LanguageSwitcher \/>/);
  assert.doesNotMatch(provider, /navigator.language|localStorage|setLocale/);
  for (const prefix of [...SUPPORTED_LOCALES, 'cz']) {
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
  for (const locale of ['cs', 'fr', 'en', 'es']) {
    const checkout = '/' + locale + '/checkout/watch?ref=order#address';
    assert.equal(getSafeReturnUrl(checkout), checkout);
  }
  assert.equal(getSafeReturnUrl('/cz/checkout/watch'), '/cs/checkout/watch');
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
