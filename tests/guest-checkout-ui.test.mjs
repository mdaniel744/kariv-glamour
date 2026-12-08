import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import test from 'node:test';
import React from 'react';
import ts from 'typescript';
import { renderToStaticMarkup } from 'react-dom/server';
import { forgetCheckoutAttempt, getCheckoutAttempt } from '../src/lib/checkoutAttempt.js';
import * as shipping from '../src/lib/shipping.js';
import * as checkoutTerms from '../src/lib/checkoutTerms.js';
import * as purchasePolicyUi from '../src/lib/purchasePolicyUi.js';
import * as productMerchant from '../src/lib/productMerchant.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const dictionary = JSON.parse(read('src/locales/de/common.json'));
function translate(key, values = {}) {
  const result = key.replace(/^common:/, '').split('.').reduce((value, name) => value?.[name], dictionary);
  return typeof result === 'string' ? result.replace(/{{(\w+)}}/g, (_, name) => values[name] || '') : key;
}
function component(path, imports) {
  const { outputText } = ts.transpileModule(read(path), {
    fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  const exports = {};
  compileFunction(outputText, ['exports', 'require'])(exports, key => {
    assert.ok(key in imports, key);
    return imports[key];
  });
  return exports.default;
}

test('signed-out checkout renders the watch, address fields, country, and escrow quote without waiting for authentication', () => {
  const empty = () => null;
  const formatMoney = (amount, currency = 'EUR') => new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(amount);
  const imports = {
    react: React, 'next/navigation': { useRouter: () => ({}) }, 'lucide-react': { ArrowLeft: empty, Check: empty, Lock: empty },
    'react-i18next': { useTranslation: () => ({ t: translate }) },
    '@/components/LocalizedLink': ({ to, children }) => React.createElement('a', { href: to }, children),
    '@/lib/localize': { useLocalizedField: () => ({ localize: (p, k) => p[k] }) },
    '@/lib/AuthContext': { useAuth: () => ({ user: null, isLoadingAuth: true }) },
    '@/hooks/useCheckoutQuoteTime': { useCheckoutQuoteTime: () => null },
    '@/lib/cartContext': { useCart: () => ({}) },
    '@/lib/currencyContext': { useStorefrontPricing: () => ({ locale: 'de', getPricing: productMerchant.getProductPricing, formatMoney }) },
    '@/lib/productMerchant': productMerchant, '@/lib/purchasePolicyUi': purchasePolicyUi,
    '@/lib/slug': { productSlug: () => 'testuhr' }, '@/lib/googleAdsTag': {}, '@/lib/checkoutAttempt': {},
    '@/lib/shipping': shipping, '@/lib/checkoutTerms': checkoutTerms, '@/lib/constants': { formatPrice: formatMoney },
    '@/actions/orders': {}, '@/actions/customers': {},
  };
  imports['@/components/checkout/ShippingCountrySelect'] = component('src/components/checkout/ShippingCountrySelect.jsx', imports);
  imports['@/components/checkout/PurchaseDisclosures'] = component('src/components/checkout/PurchaseDisclosures.jsx', imports);
  const Checkout = component('src/page-content/Checkout.jsx', imports);
  const props = {
    id: 'watch', destination: 'DE', initialProduct: { id: 'watch', productTitle: 'Testuhr', dealerId: 'verified', price: 1390,
      currency: 'EUR', availability: 'In Stock', isPublished: true, stockQuantity: 1,
      purchasePolicy: { dealerId: 'verified', sellerName: 'Uhrenhaus', purchaseRoute: 'escrow' } },
  };
  const html = renderToStaticMarkup(React.createElement(Checkout, props));
  assert.match(html, /als Gast bestellen/);
  assert.match(html, /name="email"/);
  assert.match(html, /name="shipping-postalCode"/);
  assert.match(html, /<dt>Versicherter Versand<\/dt><dd[^>]*>Kostenlos<\/dd>/);
  assert.match(html, /Rechnungsadresse/);
  assert.match(html, /value="DE" selected/);
  assert.doesNotMatch(html, /value="AT"|Zusätzliche MwSt/);
  for (const copy of ['Warenwert netto', 'MwSt. (19 %)', '1.168,07', '221,93', '1.390,00', 'Uhrenhaus', 'Kariv Glamour s.r.o.', 'Banküberweisung', 'Versicherter Versand', 'MwSt.', '14 Tage', 'Zahlungspflichtig bestellen']) assert.ok(html.includes(copy), copy);
  assert.doesNotMatch(html, /href="\/(login|register)/);
  const blocked = renderToStaticMarkup(React.createElement(Checkout, { ...props, initialProduct: {
    ...props.initialProduct, purchasePolicy: { ...props.initialProduct.purchasePolicy, purchaseRoute: 'manual_review' },
  } }));
  assert.match(blocked, /Onlinezahlung derzeit nicht verfügbar/);
  assert.match(blocked, /Testuhr/);
  const foreignListing = renderToStaticMarkup(React.createElement(Checkout, { ...props, initialProduct: {
    ...props.initialProduct, currency: 'USD',
  } }));
  assert.match(foreignListing, /1.390,00/);
  assert.match(foreignListing, /Beim Händler einen Angebotspreis in Euro anfragen/);
  assert.match(foreignListing, /href="\/product\/testuhr#dealer-contact"/);
  assert.doesNotMatch(foreignListing, /Zahlungspflichtig bestellen/);
});

test('guest retries retain two independent 256-bit keys; confirmed orders and account changes get new keys', () => {
  const values = new Map();
  const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
  } });
  try {
    const a = getCheckoutAttempt('watch-a', null);
    assert.match(a.guestAccessKey, /^[a-f0-9]{64}$/);
    assert.notEqual(a.idempotencyKey, a.guestAccessKey);
    assert.deepEqual(getCheckoutAttempt('watch-a', null), a);
    assert.equal(getCheckoutAttempt('watch-a', null, a), a);
    assert.notEqual(getCheckoutAttempt('watch-b', null).guestAccessKey, a.guestAccessKey);
    assert.equal(getCheckoutAttempt('watch-a', 'buyer', a).guestAccessKey, undefined);
    forgetCheckoutAttempt(a);
    assert.notEqual(getCheckoutAttempt('watch-a', null).idempotencyKey, a.idempotencyKey);
  } finally {
    if (old) Object.defineProperty(globalThis, 'sessionStorage', old);
    else delete globalThis.sessionStorage;
  }
});
