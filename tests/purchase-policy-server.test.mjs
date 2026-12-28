import * as marketplaceDealers from '../src/lib/marketplaceDealers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as purchasePolicy from '../src/lib/purchasePolicy.js';

const source = readFileSync(new URL('../src/lib/purchasePolicyServer.js', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function fixture({
  destinations = [],
  destinationError = null,
  profile = null,
  profileError = null,
  application = null,
  ownerId = 'kariv-owner',
  applicationError = null,
  completedSales = 0,
  ordersError = null,
  unresolvedDisputes = 0,
  disputesError = null,
} = {}) {
  const reads = [];
  const database = {
    rpc(name, params) {
      assert.equal(name, 'kariv_escrow_checkout_ready_dealers');
      assert.equal(params.p_store_id, 'kariv');
      return { select(columns) {
        assert.equal(columns, 'policy_revision');
        return { limit: async n => {
          assert.equal(n, 1);
          return { data: destinations, error: destinationError };
        } };
      }, eq(field, id) {
        assert.equal(field, 'dealer_user_id');
        assert.equal(id, 'dealer-new');
        return { maybeSingle: async () => ({ data: destinations.some(row => row.purchase_route === 'escrow' && row.verified_at) ? { policy_revision: 1 } : null, error: destinationError }) };
      } };
    },
    from(table) {
      const filters = [];
      const result = table === 'store_payment_destinations'
        ? { data: destinations, error: destinationError }
        : table === 'dealer_commerce_profiles'
          ? { data: profile, error: profileError }
          : table === 'stores'
            ? { data: { id: 'kariv', owner_user_id: ownerId }, error: null }
          : table === 'dealer_applications'
            ? { data: [application].flat().filter(Boolean).map((row) => ({ dealer_user_id: 'dealer-new', ...row })), error: applicationError }
            : table === 'orders'
              ? { data: null, error: ordersError, count: completedSales }
              : table === 'disputes'
                ? { data: null, error: disputesError, count: unresolvedDisputes }
                : null;
      assert.ok(result, `Unexpected table: ${table}`);
      const finish = () => {
        reads.push({ table, filters });
        return Promise.resolve({ ...result, count: Array.isArray(result.data) ? result.data.length : null });
      };
      const query = {
        select() { return query; },
        eq(field, value) { filters.push([field, value]); return query; },
        in(field, values) {
          filters.push([field, values]);
          return table === 'store_payment_destinations' ? finish() : query;
        },
        order() { return query; },
        limit() { return query; },
        range() { return query; },
        single: finish,
        maybeSingle: finish,
        or() { return finish(); },
        then(resolve, reject) { return finish().then(resolve, reject); },
      };
      return query;
    },
  };
  const imports = {
    'server-only': {},
    './supabaseAdmin.js': { isSupabaseAdminConfigured: true, supabaseAdmin: database },
    './supabaseData.js': { STORE_ID: 'kariv' },
    './orderIdentities.js': { loadIdentities: async () => new Map() },
    './purchasePolicy.js': purchasePolicy,
    './marketplaceDealers.js': marketplaceDealers,
  };
  const module = { exports: {} };
  compileFunction(outputText, ['require', 'module', 'exports'])((specifier) => {
    assert.ok(specifier in imports, `Unmocked dependency ${specifier}`);
    return imports[specifier];
  }, module, module.exports);
  return { getProductPurchasePolicy: module.exports.getProductPurchasePolicy, catalogOrderNotice: module.exports.catalogOrderNotice, reads };
}

test('catalogue notice states a payment pause only after confirming no eligible dealers', async () => {
  assert.match(await fixture().catalogOrderNotice(), /derzeit pausiert/);
  assert.match(await fixture({destinationError: new Error()}).catalogOrderNotice(), /jeweiligen Angebot/);
  assert.equal(await fixture({destinations: [{policy_revision: 1}]}).catalogOrderNotice(), '');
});

const karivProduct = {
  id: 'watch-1', dealer_id: null, price: 4000, sale_price: 3500, currency: 'EUR',
};
const dealerProduct = {
  id: 'watch-2', dealer_id: 'dealer-new', price: 4496, sale_price: null, currency: 'EUR',
};

test('unassigned inventory cannot be purchased even with platform payment details', async () => {
  const f = fixture({ destinations: [{ purchase_route: 'kariv_direct', verified_at: '2026-09-21' }] });
  const policy = await f.getProductPurchasePolicy(karivProduct);
  assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
  assert.equal(policy.directEligible, false);
  assert.equal(policy.sellerName, '');
  assert.equal(policy.sourceValueEur, 3500);
  assert.deepEqual(policy.reasonCodes, ['seller_unassigned']);
  assert.deepEqual(f.reads, []);
});

test('an approved dealer sells through the verified platform escrow destination', async () => {
  const f = fixture({
    destinations: [{
      purchase_route: 'escrow',
      beneficiary_name: 'Kariv Glamour s.r.o.',
      iban: 'CZ6508000000001234567899',
      bank_name: 'Czech Bank',
      verified_at: '2026-09-21T00:00:00Z',
    }],
    application: {
      company_name: 'New Dealer Ltd',
      status: 'approved',
      reviewed_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    },
  });

  const policy = await f.getProductPurchasePolicy(dealerProduct);

  assert.equal(policy.sellerName, 'New Dealer Ltd');
  assert.equal(policy.dealerTier, null);
  assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.ESCROW);
  assert.equal(policy.escrowRequired, true);
  assert.equal(policy.sourceValueEur, 4496);
  assert.equal(policy.directEligible, false);
  assert.deepEqual(policy.reasonCodes, ['dealer_approved']);
  assert.deepEqual(f.reads.map(({ table }) => table).sort(), ['dealer_applications', 'stores']);
});

test('an approved seller and payment destination cannot override an offer-specific hold', async () => {
  const f = fixture({
    application: { company_name: 'Dealer GmbH', status: 'approved', created_at: '2026-01-01' },
    destinations: [{ purchase_route: 'escrow', verified_at: '2026-01-01' }],
  });
  for (const id of ['cacafa00-9e0f-40e9-b67e-57fe011aad36', '4cacce1b-7463-46c9-846a-b97e0841a87a']) {
    const policy = await f.getProductPurchasePolicy({ ...dealerProduct, id });
    assert.equal(policy.purchaseRoute, 'manual_review');
    assert.deepEqual(policy.reasonCodes, ['offer_under_review']);
    assert.equal(policy.directEligible, false);
  }
  assert.deepEqual(f.reads, []);
  const other = await f.getProductPurchasePolicy({ ...dealerProduct, id: 'bdaa235f-7fcb-4437-ac19-f52aaadc7fa2' });
  assert.equal(other.purchaseRoute, 'escrow');
});

test('an approved address alone cannot authorize a sale, even with a payment destination', async () => {
  const input = {
    application: { company_name: '43 Quai Perrache, 69002 Lyon', status: 'approved', created_at: '2026-01-01' },
    destinations: [{ purchase_route: 'escrow', verified_at: '2026-01-01' }],
  };
  const policy = await fixture(input).getProductPurchasePolicy(dealerProduct);
  assert.equal(policy.sellerApproved, false);
  assert.equal(policy.purchaseRoute, 'manual_review');
  assert.notEqual(policy.sellerName, input.application.company_name);
});

test('a legacy foreign-currency watch remains attributable but cannot be ordered in euros', async () => {
  const input = {
    application: { company_name: 'Watches SA', status: 'approved', created_at: '2026-01-01' },
    destinations: [{ purchase_route: 'escrow', verified_at: '2026-01-01' }],
  };
  const watch = { ...dealerProduct, price: 1000, sale_price: 900, currency: 'CHF' };
  const policy = await fixture(input).getProductPurchasePolicy(watch);
  assert.equal(policy.sellerApproved, true);
  assert.equal(policy.sellerName, 'Watches SA');
  assert.equal(policy.sourceValueEur, null);
  assert.equal(policy.purchaseRoute, 'manual_review');
  assert.deepEqual(policy.reasonCodes, ['eur_price_required']);
});

test('missing or unreadable payout setup keeps the product visible but unavailable for checkout', async () => {
  for (const destinationError of [null, { code: 'PGRST205' }, { code: 'PGRST000' }]) {
    const f = fixture({ destinationError, application: {
      company_name: 'New Dealer Ltd', status: 'approved', created_at: '2026-01-01',
    } });
    const policy = await f.getProductPurchasePolicy(dealerProduct);
    assert.equal(policy.sellerApproved, true);
    assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
    assert.deepEqual(policy.reasonCodes, ['escrow_payment_unavailable']);
  }
});

test('the latest dealer application must be approved before checkout is enabled', async () => {
  const f = fixture({
    application: { company_name: 'Pending Dealer', status: 'pending', created_at: new Date().toISOString() },
    destinations: [{ purchase_route: 'escrow', beneficiary_name: 'Kariv', iban: 'CZ00', bank_name: 'Bank', verified_at: new Date().toISOString() }],
    profile: { tier: 'trusted', direct_sales_enabled: true, seller_verified: true },
    completedSales: 100,
  });
  const policy = await f.getProductPurchasePolicy(dealerProduct);
  assert.equal(policy.sellerApproved, false);
  assert.equal(policy.dealerTier, null);
  assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
  assert.deepEqual(policy.reasonCodes, ['seller_not_approved']);
  assert.ok(f.reads.filter((read) => read.table === 'dealer_applications')
    .every((read) => read.filters.some(([field, value]) => field === 'store_id' && value === 'kariv')));
});

test('missing, rejected or unreadable applications do not become pending onboarding', async () => {
  for (const application of [null, { status: 'rejected' }, { status: 'suspended' }]) {
    const f = fixture({
      application,
      destinations: [{ purchase_route: 'escrow', beneficiary_name: 'Kariv', iban: 'CZ00', bank_name: 'Bank', verified_at: new Date().toISOString() }],
    });
    assert.equal((await f.getProductPurchasePolicy(dealerProduct)).purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
  }
  const unavailable = fixture({ application: { status: 'pending' }, applicationError: { message: 'Unavailable' } });
  assert.equal((await unavailable.getProductPurchasePolicy(dealerProduct)).purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
});

test('sales history, tiers and dispute metrics are not queried for approved dealer checkout', async () => {
  const f = fixture({
    application: { status: 'approved', company_name: 'Dealer', created_at: '2025-01-01' },
    profile: { tier: 'enterprise', underwritten: true, direct_sales_enabled: true, seller_verified: true,
      direct_limit_eur: 100000, payment_details_verified_at: '2026-01-01', payment_beneficiary_name: 'Dealer',
      payment_iban: 'CZ00', payment_bank_name: 'Bank' },
    completedSales: 100,
    unresolvedDisputes: null,
    destinations: [{ purchase_route: 'escrow', beneficiary_name: 'Kariv', iban: 'CZ00', bank_name: 'Bank', verified_at: '2026-01-01' }],
  });
  const policy = await f.getProductPurchasePolicy(dealerProduct);
  assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.ESCROW);
  assert.deepEqual(policy.reasonCodes, ['dealer_approved']);
  assert.equal(f.reads.some(({ table }) => ['dealer_commerce_profiles', 'orders', 'disputes'].includes(table)), false);
});

test('a store owner and dealers with conflicting latest approvals cannot sell through checkout', async () => {
  const latest = { company_name: 'Dealer', status: 'approved', created_at: '2026-11-01T12:00:00Z' };
  for (const options of [
    { application: latest, ownerId: 'dealer-new' },
    { application: [latest, { ...latest, status: 'revoked' }] },
  ]) {
    const f = fixture(options);
    const policy = await f.getProductPurchasePolicy(dealerProduct);
    assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
  }
});
