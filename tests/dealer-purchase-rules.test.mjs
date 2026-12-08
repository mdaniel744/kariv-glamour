import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { evaluatePurchasePolicy } from '../src/lib/purchasePolicy.js';

const serverPolicy = await readFile(new URL('../src/lib/purchasePolicyServer.js', import.meta.url), 'utf8');
const adminLayout = await readFile(new URL('../src/page-content/admin/AdminLayout.jsx', import.meta.url), 'utf8');
const legacyRoute = await readFile(new URL('../src/page-content/admin/AdminDealerPurchaseRules.jsx', import.meta.url), 'utf8');

test('the base seller routing decision is independent of volume and tier', () => {
  const dealer = { dealerId: 'verified-dealer', sellerApproved: true, platformEscrowPaymentReady: true };
  for (const tier of ['probationary', 'enterprise']) {
    const policy = evaluatePurchasePolicy({ ...dealer, configuredTier: tier, completedSales: 0, sourceValueEur: 30_000 });
    assert.equal(policy.purchaseRoute, 'escrow');
    assert.deepEqual(policy.reasonCodes, ['dealer_approved']);
  }
  assert.equal(evaluatePurchasePolicy({ ...dealer, sellerApproved: false }).purchaseRoute, 'manual_review');
  assert.equal(evaluatePurchasePolicy({ sellerApproved: true }).purchaseRoute, 'manual_review');
});

test('the seller assessment uses the verified marketplace application', () => {
  const assessment = serverPolicy.slice(
    serverPolicy.indexOf('export async function loadDealerCommerceAssessment'),
    serverPolicy.indexOf('// Accepts a product id'),
  );
  assert.match(assessment, /loadVerifiedMarketplaceDealers\(supabaseAdmin, STORE_ID, \[dealerId\]\)/);
  assert.doesNotMatch(assessment, /dealer_commerce_profiles|from\('orders'\)|from\('disputes'\)/);
});

test('administrators can verify bank details and explicitly enable direct payment', () => {
  assert.match(adminLayout, /to: '\/admin\/dealer-purchase-rules'/);
  assert.match(adminLayout, /to: '\/admin\/dealer-applications'/);
  assert.match(legacyRoute, /updateDealerPurchasePolicy\(draft\)/);
  assert.match(legacyRoute, /paymentDetailsVerified: false, directSalesEnabled: false/);
  assert.match(legacyRoute, /Direktzahlungen an diesen Händler freigeben/);
});
