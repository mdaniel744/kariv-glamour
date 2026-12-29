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
  readyDealer = { policy_revision: 1 },
  readinessError = null,
  profile = null,
  profileError = null,
  application = null,
  ownerId = 'kariv-owner',
  applicationError = null,
  completedSales = 0,
  disputedId = null,
  orderPageCap = 100,
  incompleteOrders = false,
  ordersError = null,
  unresolvedDisputes = 0,
  disputesError = null,
} = {}) {
  const reads = [];
  const database = {
    rpc(name, params) {
      assert.equal(name, 'kariv_invoice_checkout_ready_dealers');
      assert.deepEqual(params, { p_store_id: 'kariv' });
      return { eq(field, id) {
        assert.equal(field, 'dealer_user_id');
        assert.equal(id, 'dealer-new');
        reads.push({ table: name, filters: [[field, id]] });
        return { maybeSingle: async () => ({ data: readyDealer, error: readinessError }) };
      } };
    },
    from(table) {
      const filters = [];
      let after = 0, limit = Infinity;
      const result = table === 'dealer_commerce_profiles'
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
        if (table === 'orders') {
          const count = completedSales - after;
          const length = incompleteOrders ? 0 : Math.min(count, orderPageCap, limit);
          const data = Array.from({ length }, (_, i) => ({ id: 'order-' + (after + i + 1) }));
          return Promise.resolve({ ...result, data, count });
        }
        if (table === 'disputes') {
          const ids = filters.find(([field]) => field === 'order_id')[1];
          return Promise.resolve({ ...result, count: ids.includes(disputedId) ? 1 : unresolvedDisputes });
        }
        return Promise.resolve({ ...result, count: Array.isArray(result.data) ? result.data.length : null });
      };
      const query = {
        select(columns) {
          if (table === 'orders') assert.equal(columns, 'id');
          if (table === 'disputes') assert.equal(columns, 'order_id');
          return query;
        },
        gt(field, id) { assert.equal(field, 'id'); after = Number(id.slice(6)); return query; },
        eq(field, value) { filters.push([field, value]); return query; },
        in(field, values) {
          filters.push([field, values]);
          return query;
        },
        order(field) { if (table === 'orders') assert.equal(field, 'id'); return query; },
        limit(n) { limit = n; return query; },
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

test('catalogue states the dealer sells on invoice and payment is due before dispatch', async () => {
  const notice = await fixture().catalogOrderNotice();
  assert.match(notice, /verbindlich.*Händler.*Überweisung.*Rechnung.*vor dem Versand/);
  assert.doesNotMatch(notice, /unverbindlich|Anfrage/);
});

const karivProduct = {
  id: 'watch-1', dealer_id: null, price: 4000, sale_price: 3500, currency: 'EUR',
};
const dealerProduct = {
  id: 'watch-2', dealer_id: 'dealer-new', price: 4496, sale_price: null, currency: 'EUR',
};

test('unassigned inventory cannot be purchased on invoice', async () => {
  const f = fixture();
  const policy = await f.getProductPurchasePolicy(karivProduct);
  assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
  assert.equal(policy.directEligible, false);
  assert.equal(policy.sellerName, '');
  assert.equal(policy.sourceValueEur, 3500);
  assert.deepEqual(policy.reasonCodes, ['seller_unassigned']);
  assert.deepEqual(f.reads, []);
});

test('eligible dealers accept binding invoice orders without collecting payment at checkout', async () => {
  const f = fixture({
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
  assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.INVOICE_ORDER);
  assert.equal(policy.escrowRequired, false);
  assert.equal(policy.sourceValueEur, 4496);
  assert.equal(policy.directEligible, false);
  assert.deepEqual(policy.reasonCodes, ['invoice_before_dispatch']);
  assert.deepEqual(f.reads.map(({ table }) => table).sort(), ['dealer_applications', 'dealer_commerce_profiles', 'kariv_invoice_checkout_ready_dealers', 'orders', 'stores']);
});

test('an approved seller and invoice readiness cannot override an offer-specific hold', async () => {
  const f = fixture({
    application: { company_name: 'Dealer GmbH', status: 'approved', created_at: '2026-01-01' },
  });
  for (const id of ['cacafa00-9e0f-40e9-b67e-57fe011aad36', '4cacce1b-7463-46c9-846a-b97e0841a87a']) {
    const policy = await f.getProductPurchasePolicy({ ...dealerProduct, id });
    assert.equal(policy.purchaseRoute, 'manual_review');
    assert.deepEqual(policy.reasonCodes, ['offer_under_review']);
    assert.equal(policy.directEligible, false);
  }
  assert.deepEqual(f.reads, []);
  const other = await f.getProductPurchasePolicy({ ...dealerProduct, id: 'bdaa235f-7fcb-4437-ac19-f52aaadc7fa2' });
  assert.equal(other.purchaseRoute, 'invoice_order');
});

test('an approved address alone cannot authorize an invoice order', async () => {
  const input = {
    application: { company_name: '43 Quai Perrache, 69002 Lyon', status: 'approved', created_at: '2026-01-01' },
  };
  const policy = await fixture(input).getProductPurchasePolicy(dealerProduct);
  assert.equal(policy.sellerApproved, false);
  assert.equal(policy.purchaseRoute, 'manual_review');
  assert.notEqual(policy.sellerName, input.application.company_name);
});

test('a legacy foreign-currency watch remains attributable but cannot be ordered in euros', async () => {
  const input = {
    application: { company_name: 'Watches SA', status: 'approved', created_at: '2026-01-01' },
  };
  const watch = { ...dealerProduct, price: 1000, sale_price: 900, currency: 'CHF' };
  const policy = await fixture(input).getProductPurchasePolicy(watch);
  assert.equal(policy.sellerApproved, true);
  assert.equal(policy.sellerName, 'Watches SA');
  assert.equal(policy.sourceValueEur, null);
  assert.equal(policy.purchaseRoute, 'manual_review');
  assert.deepEqual(policy.reasonCodes, ['eur_price_required']);
});

test('only a successful invoice readiness lookup with a positive integer revision enables checkout', async () => {
  const application = { company_name: 'New Dealer Ltd', status: 'approved', created_at: '2026-01-01' };
  for (const options of [{ readinessError: { code: 'PGRST202' } }, {readyDealer:null},
    ...[0,-1,1.5,'1',null].map(policy_revision => ({readyDealer:{policy_revision}}))]) {
    const f = fixture({ application, ...options });
    const policy = await f.getProductPurchasePolicy(dealerProduct);
    assert.equal(policy.sellerApproved, true);
    assert.equal(policy.purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
    assert.deepEqual(policy.reasonCodes, ['dealer_review_required']);
    assert.ok(f.reads.some(r => r.table === 'kariv_invoice_checkout_ready_dealers'));
  }
});

test('the latest dealer application must be approved before checkout is enabled', async () => {
  const f = fixture({
    application: { company_name: 'Pending Dealer', status: 'pending', created_at: new Date().toISOString() },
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
    });
    assert.equal((await f.getProductPurchasePolicy(dealerProduct)).purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
  }
  const unavailable = fixture({ application: { status: 'pending' }, applicationError: { message: 'Unavailable' } });
  assert.equal((await unavailable.getProductPurchasePolicy(dealerProduct)).purchaseRoute, purchasePolicy.PURCHASE_ROUTES.MANUAL_REVIEW);
});

test('holds, disputes and failed lookups block invoice orders', async () => {
  const application = { status: 'approved', company_name: 'New Dealer Ltd', created_at: '2025-01-01' };
  const clear = { compliance_status: 'clear', refund_status: 'clear' };
  for (const option of [{profileError: {}}, {ordersError: {}}, {completedSales: 1, incompleteOrders: true},
    {completedSales: 1, disputesError: {}}, {completedSales: 1, unresolvedDisputes: 1},
    {profile: {...clear, escrow_enabled:false}}, {profile: {...clear, compliance_status:'hold'}},
    {profile: {...clear, refund_status:'hold'}}]) {
    const policy = await fixture({application,...option}).getProductPurchasePolicy(dealerProduct);
    assert.equal(policy.purchaseRoute,'manual_review');
  }
  assert.equal((await fixture({application,profile: clear}).getProductPurchasePolicy(dealerProduct)).purchaseRoute,'invoice_order');
});

test('dealer disputes are checked in bounded batches including orders beyond the server page limit', async () => {
  const application = { status: 'approved', company_name: 'New Dealer Ltd', created_at: '2025-01-01' };
  for (const disputedId of [null, 'order-203']) {
    const f = fixture({ application, completedSales: 203, orderPageCap: 75, disputedId });
    const result = await f.getProductPurchasePolicy({ dealerId: 'dealer-new', currency: 'EUR', price: 4500, salePrice: 3100 });
    assert.equal(result.purchaseRoute, disputedId ? 'manual_review' : 'invoice_order');
    assert.equal(result.sourceValueEur, 3100);
    const orders = f.reads.filter(read => read.table === 'orders');
    assert.equal(orders.length, 3);
    for (const read of orders) {
      assert.deepEqual(read.filters, [['store_id', 'kariv'], ['dealer_user_id', 'dealer-new']]);
    }
    const disputes = f.reads.filter(read => read.table === 'disputes');
    assert.deepEqual(disputes.map(read => read.filters[0][1].length), [75, 75, 53]);
    for (const read of disputes) assert.deepEqual(read.filters[1], ['status', ['open', 'under_review']]);
  }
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
