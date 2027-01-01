import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkoutPath,
  isProtectedPurchase,
  publicPurchasePolicy,
  readPurchasePolicy,
} from '../src/lib/purchasePolicyUi.js';
import { readFileSync } from 'node:fs';

test('unassigned and reassigned watches cannot use obsolete purchase terms', () => {
  const cached = { dealerId: 'previous-dealer', sellerName: 'Previous business', purchaseRoute: 'dealer_direct' };
  for (const product of [
    { dealerId: null, created_by_id: 'kariv-admin' },
    { dealerId: null, purchasePolicy: cached },
    { dealerId: 'new-dealer', purchasePolicy: cached },
    { dealerId: 'dealer-1' },
  ]) {
    const policy = readPurchasePolicy(product);
    assert.equal(policy.purchaseRoute, 'manual_review');
    assert.equal(policy.sellerName, '');
    assert.equal(isProtectedPurchase(policy), false);
    assert.equal(policy.buyerMayChooseProtection, false);
  }
});

test('new checkout always includes protection and drops cached direct-payment routes', () => {
  const previous = readPurchasePolicy({
    dealerId: 'seller', purchasePolicy: { dealerId: 'seller', sellerApproved: true, purchaseRoute: 'dealer_direct', buyerMayChooseProtection: true },
  });
  const current = readPurchasePolicy({
    dealerId: 'seller', purchasePolicy: { dealerId: 'seller', sellerApproved: true, purchaseRoute: 'escrow' },
  });
  assert.equal(previous.purchaseRoute, 'manual_review');
  assert.equal(previous.buyerMayChooseProtection, false);
  assert.equal(isProtectedPurchase(current), true);
  assert.equal(current.sellerApproved, true);
  assert.equal(checkoutPath('watch'), '/checkout/watch');
});

test('invoice checkout requires current dealer approval, name and supported language', () => {
  const purchasePolicy = { dealerId: 'seller', sellerApproved: true, sellerName: 'Uhrenhaus', purchaseRoute: 'invoice_order' };
  const product = { dealerId: 'seller', purchasePolicy };
  assert.equal(readPurchasePolicy(product, 'de').purchaseRoute, 'invoice_order');
  for (const locale of ['en','cs','fr','es']) assert.equal(readPurchasePolicy(product, locale).purchaseRoute, 'invoice_order');
  assert.equal(readPurchasePolicy(product, 'it').purchaseRoute, 'manual_review');
  for (const change of [{ sellerApproved: false }, { sellerName: '' }, { purchaseRoute: 'availability_request' }, { dealerId: 'old' }]) {
    assert.equal(readPurchasePolicy({ ...product, purchasePolicy: { ...purchasePolicy, ...change } }).purchaseRoute, 'manual_review');
  }
});

test('public policy projection excludes internal assessment metrics', () => {
  const result = publicPurchasePolicy({
    sellerType: 'dealer',
    dealerId: 'dealer-1',
    sellerName: 'Prague Watch House',
    dealerTier: 'standard',
    purchaseRoute: 'dealer_direct',
    directEligible: true,
    escrowRequired: false,
    buyerMayChooseProtection: true,
    directLimitEur: 10_000,
    reasonCodes: ['dealer_direct_eligible'],
    unresolvedDisputes: 0,
    completedSales: 15,
  });

  assert.equal(result.completedSales, undefined);
  assert.equal(result.unresolvedDisputes, undefined);
  assert.equal(result.dealerTier, undefined);
  assert.equal(result.directLimitEur, undefined);
  assert.equal(result.reasonCodes, undefined);
  assert.equal(result.purchaseRoute, 'dealer_direct');
});

test('authentication redirect preserves an optional protection route', () => {
  const middleware = readFileSync(new URL('../middleware.js', import.meta.url), 'utf8');
  assert.ok(middleware.includes("login.searchParams.set('returnTo', pathname + search)"));
});

test('only orderable dealer watches have guest access to cart and checkout', () => {
  const detail = readFileSync(new URL('../src/page-content/ProductDetail.jsx', import.meta.url), 'utf8');
  assert.match(detail, /if \(!inCart\) addToCart\(product\)/);
  assert.match(detail, /router\.push\(localePath\('\/cart'\)\)/);
  assert.match(detail, /canPurchase && <div[^>]*>[\s\S]+?<LocalizedLink\s+to=\{checkoutPath\}/);
  assert.match(detail, /paymentAvailable=\{canPurchase\}/);
  assert.doesNotMatch(detail, /BuyNowAuthModal|setShowAuthModal|!isAuthenticated/);
});
