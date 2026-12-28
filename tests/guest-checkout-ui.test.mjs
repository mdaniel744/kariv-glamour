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

function checkoutFixture() {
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
      purchasePolicy: { dealerId: 'verified', sellerApproved: true, sellerName: 'Uhrenhaus', purchaseRoute: 'escrow' } },
  };
  return { Checkout, props, imports, empty };
}

test('signed-out checkout renders the watch, address fields, country, and escrow quote without waiting for authentication', () => {
  const { Checkout, props } = checkoutFixture();
  const html = renderToStaticMarkup(React.createElement(Checkout, props));
  assert.match(html, /als Gast bestellen/);
  assert.match(html, /name="email"/);
  assert.match(html, /name="shipping-postalCode"/);
  assert.match(html, /Rechnungsadresse/);
  assert.match(html, /value="DE" selected/);
  assert.doesNotMatch(html, /value="AT"|Zusätzliche MwSt/);
  for (const copy of ['Warenwert netto', 'MwSt. (19 %)', '1.168,07', '221,93', '1.390,00', 'Uhrenhaus', 'Kariv Glamour s.r.o.', 'Banküberweisung', 'Versicherter Versand', 'MwSt.', '14 Tage', 'Zahlungspflichtig bestellen']) assert.ok(html.includes(copy), copy);
  assert.doesNotMatch(html, /href="\/(login|register)/);
  const blocked = renderToStaticMarkup(React.createElement(Checkout, { ...props, initialProduct: {
    ...props.initialProduct, purchasePolicy: { ...props.initialProduct.purchasePolicy, purchaseRoute: 'manual_review' },
  } }));
  assert.match(html, /24 Stunden reserviert/);
  assert.match(html, /bestätigtem Zahlungseingang/);
  assert.match(blocked, /Derzeit nicht verfügbar/);
  assert.match(blocked, /Testuhr/);
  assert.doesNotMatch(blocked, /<form|<input|Banküberweisung|Zahlungspflichtig bestellen/);
  for (const change of [
    { currency: 'USD' }, { stockQuantity: 0 }, { dealerId: 'different' }, { isPublished: false },
    { purchasePolicy: { ...props.initialProduct.purchasePolicy, sellerApproved: false } },
  ]) {
    const unavailable = renderToStaticMarkup(React.createElement(Checkout, { ...props,
      initialProduct: { ...props.initialProduct, ...change } }));
    assert.match(unavailable, /Derzeit nicht verfügbar/);
    assert.doesNotMatch(unavailable, /<form|<input|Banküberweisung|Zahlungspflichtig bestellen/);
    assert.match(unavailable, /href="\/product\/testuhr"/);
  }
});

test('availability checkout describes an unpaid request and rejects ineligible listings', () => {
  const { Checkout, props } = checkoutFixture();
  props.initialProduct.purchasePolicy.purchaseRoute = 'availability_request';
  const html = renderToStaticMarkup(React.createElement(Checkout, props));
  for (const copy of ['als Gast', 'name="email"', 'name="shipping-postalCode"', '1.390,00', 'Uhrenhaus',
    'Unverbindliche Bestellanfrage', 'Angebotspreis inkl. Versand',
    '1.168,07', '221,93', 'MwSt. (19 %)', 'Unverbindlich anfragen']) {
    assert.ok(html.includes(copy), copy);
  }
  assert.doesNotMatch(html, /24 Stunden|Käuferschutz|sofortigem Zahlungseingang|Banküberweisung|Zahlungspflichtig bestellen/);
  assert.doesNotMatch(html, /Kariv prüft die Verfügbarkeit|reserviert die Uhr nicht|keine Zahlung fällig|Der Händler bleibt Ihr Verkäufer|Zahlungen derzeit deaktiviert|Vorausrechnung|request\.(intro|terms)/);
  for (const change of [{ stockQuantity: 0 }, { dealerId: 'different' }, { currency: 'USD' }, { isPublished: false }]) {
    const blocked = renderToStaticMarkup(React.createElement(Checkout, { ...props, initialProduct: { ...props.initialProduct, ...change } }));
    assert.match(blocked, /Derzeit nicht verfügbar/);
    assert.doesNotMatch(blocked, /<form|Unverbindlich anfragen/);
  }
});

test('guest and account requests retry safely, suppress purchase events and show a private receipt', async () => {
  for (const user of [null, { id: 'buyer', email: 'test@example.org' }]) {
    const { props, imports, empty } = checkoutFixture();
    props.initialProduct.purchasePolicy.purchaseRoute = 'availability_request';
    const submissions = [];
    const state = [];
    let index = 0, purchases = 0;
    const Checkout = component('src/page-content/Checkout.jsx', {
      ...imports,
      react: {
        ...React,
        useState(initial) {
          const key = index++;
          if (!(key in state)) state[key] = initial?.country === 'DE'
            ? { ...initial, fullName: 'Test Buyer', street: 'Testweg 1', city: 'Berlin', postalCode: '10115' } : initial;
          return [state[key], value => { state[key] = value; }];
        },
        useRef(initial) {
          const key = index++;
          return state[key] ??= { current: initial };
        },
        useEffect(effect, deps) { if (deps[0]?.order) effect(); },
      },
      '@/lib/AuthContext': { useAuth: () => ({ user }) },
      '@/lib/cartContext': { useCart: () => ({ removeFromCart: empty }) },
      '@/lib/checkoutAttempt': { getCheckoutAttempt, forgetCheckoutAttempt },
      '@/lib/googleAdsTag': { trackCheckoutOrderCreated: () => { purchases++; } },
      '@/actions/customers': { saveMyProfile: async () => {} },
      '@/actions/orders': { createOrder: async payload => {
        submissions.push(payload);
        if (submissions.length === 1) throw new Error('Dropped response');
        return {
          ok: true, guestOrderPath: user ? null : '/guest-order/123#private-key',
          order: {
            availabilityRequest: true, id: '123', orderReference: 'REQ123', totalAmount: 1390, currency: 'EUR',
            sellerPaymentInstructions: 'STALE DETAILS', purchaseStatus: 'awaiting_payment', reservationExpiresAt: '2099-01-01',
          },
        };
      } },
    });
    const render = () => { index = 0; return Checkout(props); };
    const form = render().props.children.find(child => child?.type === 'form');
    if (!user) form.props.children[0].props.children[0].props.children[1].props.onChange({ target: { value: 'test@example.org' } });
    const terms = form.props.children[1].props.children.find(child => child?.type === 'label');
    terms.props.children[0].props.onChange({ target: { checked: true } });
    const submit = () => render().props.children.find(child => child?.type === 'form').props.onSubmit({ preventDefault: empty });
    await submit();
    assert.match(renderToStaticMarkup(render()), /Bitte versuchen Sie es hier erneut/);
    await submit();
    assert.equal(submissions.length, 2);
    assert.deepEqual(submissions[0], submissions[1]);
    assert.equal(submissions[1].expectedPurchaseRoute, 'availability_request');
    assert.equal(submissions[1].expectedSellerKey, 'dealer:verified');
    assert.equal(submissions[1].expectedPrice, 1390);
    assert.equal(Boolean(submissions[1].guestAccessKey), !user);
    const html = renderToStaticMarkup(render());
    assert.match(html, /Ihre Anfrage ist eingegangen/);
    assert.doesNotMatch(html, /Kariv prüft die Verfügbarkeit|Die Uhr ist nicht reserviert|Zahlungen derzeit deaktiviert|Vorausrechnung|request\.(intro|terms)/);
    assert.match(html, /REQ123/);
    assert.match(html, user ? /href="\/portal\/orders\/123"/ : /href="\/guest-order\/123"/);
    if (!user) assert.match(html, /E-Mail-Versand konnte nicht bestätigt werden/);
    assert.doesNotMatch(html, /STALE DETAILS|#private-key|Zahlungsdaten|Reserviert bis|Bestellung erfolgreich/);
    assert.equal(purchases, 0);
  }
});

test('refreshed carts exclude paused watches from checkout and subtotals', () => {
  const { props, imports, empty } = checkoutFixture();
  const renderCart = listings => {
    const Cart = component('src/page-content/Cart.jsx', {
      ...imports,
      react: {
        ...React,
        // Render the state after the server refresh has supplied the items.
        useState: initial => [Array.isArray(initial) ? listings : initial === true ? false : initial, empty],
        useEffect: empty,
      },
      'lucide-react': { ArrowLeft: empty, ShoppingBag: empty, Trash2: empty },
      '@/lib/cartContext': { useCart: () => ({ cartRestored: true, cartItems: [] }) },
      '@/actions/cart': {},
      '@/hooks/useSEO': { useSEO: empty },
    });
    return renderToStaticMarkup(React.createElement(Cart));
  };
  const paused = { ...props.initialProduct, id: 'paused', productTitle: 'Pausiert', price: 990,
    purchasePolicy: { ...props.initialProduct.purchasePolicy, purchaseRoute: 'manual_review' } };
  const request = renderCart([paused, { ...props.initialProduct,
    purchasePolicy: { ...props.initialProduct.purchasePolicy, purchaseRoute: 'availability_request' } }]);
  for (const label of ['Zur Kasse', 'Bestellübersicht', 'Gesamtpreis', 'Warenwert netto', 'MwSt. (19 %)', 'Versicherter Versand', '1.390,00']) {
    assert.ok(request.includes(label), label);
  }
  assert.doesNotMatch(request, /Uhr anfragen|Ihre Anfrage|Verfügbarkeit auf Anfrage|Kariv prüft die Verfügbarkeit|reserviert die Uhr nicht|keine Zahlung fällig|Zahlungen derzeit deaktiviert|Vorausrechnung/);
  assert.match(request, /href="\/checkout\/watch\?destination=DE"/);
  assert.doesNotMatch(request, /Banküberweisung|24 Stunden|2\.380,00/);
  const none = renderCart([paused]);
  assert.match(none, /Derzeit nicht verfügbar/);
  assert.doesNotMatch(none, /href="\/checkout\/|Banküberweisung|Bestellübersicht/);
  const mixed = renderCart([paused, props.initialProduct]);
  assert.match(mixed, /href="\/checkout\/watch\?destination=DE"/);
  assert.doesNotMatch(mixed, /href="\/checkout\/paused|2\.380,00/);
  assert.match(mixed, /1\.390,00/);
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
