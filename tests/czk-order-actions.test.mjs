import * as checkoutTerms from '../src/lib/checkoutTerms.js';
import * as shipping from '../src/lib/shipping.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { getProductPricing } from '../src/lib/productMerchant.js';
import { matchesCheckoutPrice } from '../src/lib/currencyConversion.js';
import * as orderShaping from '../src/lib/orderShaping.js';
import * as purchasePolicy from '../src/lib/purchasePolicy.js';

const today = new Date().toISOString().slice(0, 10);
const snapshot = { date: today, source: 'CNB', rates: { EUR: 24.2, USD: 22, CZK: 1 } };
const product = { id: 'watch', store_id: 'kariv', name: 'Watch', price: 1000, sale_price: 800, currency: 'EUR', stock_quantity: 1, status: 'active', dealer_id: 'dealer', images: [], brands: { name: 'Rolex' } };

const guestAccessKey = 'a'.repeat(64);
function checkout({ watch = product, rates = snapshot, existing = null, guest = false, failOnce = '', requestCount = 0 } = {}) {
  const reads = [];
  const writes = [];
  const alerts = [];
  const confirmations = [];
  const access = new Map();
  let rateCalls = 0;
  const tables = {
    orders: existing ? [{ idempotency_key: 'checkout-reference', ...existing }] : [],
    products: [{ ...watch }], kariv_checkout_contacts: [], disputes: [], order_messages: [],
    order_payment_instructions: [], customers: [],
  };
  const guestBuyerId = key => key === guestAccessKey ? 'guest1' : key === 'b'.repeat(64) ? 'guest2' : null;
  const guestBuyer = async id => access.has(id) ? { id: guestBuyerId(access.get(id)) } : null;
  const field = (row, key) => key.split('->>').reduce((record, part) => record?.[part], row);
  const client = {
    async rpc(name) { assert.fail('No reservation or payment RPC expected: ' + name); },
    from(table) {
      const rows = tables[table];
      assert.ok(rows, 'Unexpected table ' + table);
      const query = {
        filters: [], operation: 'read', count: false,
        select(_, options) { this.count = Boolean(options?.count); return this; },
        eq(key, value) { this.filters.push(row => field(row, key) === value); return this; },
        is(key, value) { this.filters.push(row => (field(row, key) ?? null) === value); return this; },
        in(key, values) { this.filters.push(row => values.includes(row[key])); return this; },
        gte(key, value) { this.filters.push(row => row[key] >= value); return this; },
        order() { return this; }, limit() { return this; },
        insert(value) { this.operation = 'insert'; this.value = value; return this; },
        upsert(value, options) {
          if (table === 'customers') assert.equal(options.onConflict, 'store_id,clerk_user_id');
          else {
            assert.equal(options.ignoreDuplicates, true);
            assert.equal(options.onConflict, 'order_id');
          }
          this.operation = 'upsert'; this.value = value; return this;
        },
        update(value) { this.operation = 'update'; this.value = value; return this; },
        async execute(single = false) {
          const matching = rows.filter(row => this.filters.every(match => match(row)));
          if (this.count) return { count: requestCount || matching.length, data: null, error: null };
          const operation = this.operation;
          const value = this.value;
          if (failOnce === table + '.' + operation) {
            failOnce = '';
            return { data: null, error: { message: 'Staged write interrupted' } };
          }
          if (operation === 'read') reads.push({ table });
          else if (operation === 'insert') {
            if (rows.some(row => row.id === value.id)) return { data: null, error: { code: '23505' } };
            rows.push({ ...value });
            matching.push(rows.at(-1));
            writes.push({ table, value });
          } else if (operation === 'upsert') {
            if (!rows.some(row => row.order_id === value.order_id)) {
              rows.push({ ...value });
              writes.push({ table, value });
            }
          } else if (operation === 'update') {
            for (const row of matching) {
              Object.assign(row, value);
              writes.push({ table, value });
            }
          }
          return { data: structuredClone(single ? matching[0] || null : matching), error: null };
        },
        maybeSingle() { return this.execute(true); },
        single() { return this.execute(true); },
        then(resolve, reject) { return this.execute().then(resolve, reject); },
      };
      return query;
    },
  };
  const imports = {
    '@/lib/checkoutTerms': checkoutTerms,
    '@/lib/shipping': shipping,
    '@/lib/orderBuyer': {
      guestBuyerId, guestNetworkKey: async () => 'network', isOrderId: value => typeof value === 'string' && value.length === 36,
      setGuestAccess: async (id, key) => { access.set(id, key); },
      getGuestOrderBuyer: guestBuyer, getOrderBuyer: guestBuyer,
    },
    '@/lib/guestOrderEmail': {
      sendGuestOrderEmail: async (...args) => { confirmations.push(args); return true; },
      sendRequestAlert: async (...args) => { alerts.push(args); return true; },
    },
    './publicProducts.js': { readPublicProducts: async () => [{ productTitle_de: 'Uhr', dealerId: watch.dealer_id }] },
    '@/lib/supabaseAdmin': { supabaseAdmin: client },
    '@/lib/serverAuth': { getCurrentUser: async () => guest ? null : ({ id: 'buyer', emailVerified: true }), requireDealer: async () => ({ id: 'dealer' }), requireAdmin: async () => ({ id: 'admin' }) },
    '@/lib/supabaseData': { STORE_ID: 'kariv' },
    '@/lib/catalogTranslations': { loadCatalogTranslations: async () => ({ watch: { productTitle_cs: 'České hodinky', productTitle_en: 'English watch' } }) },
    '@/lib/orderIdentities': { loadIdentities: async () => new Map() },
    '@/lib/orderShaping': orderShaping,
    '@/lib/escrowConstants': { isValidEscrowTransition: () => false },
    '@/lib/productMerchant': { getProductPricing },
    '@/lib/currencyConversion': { matchesCheckoutPrice },
    '@/lib/exchangeRatesServer': { getCzkExchangeRates: async () => { rateCalls++; return rates; } },
    '@/lib/purchasePolicy': purchasePolicy,
    '@/lib/purchasePolicyServer': {
      getProductPurchasePolicy: async item => ({
        ...purchasePolicy.evaluatePurchasePolicy({
          dealerId: item.dealer_id, sellerApproved: Boolean(item.dealer_id), sellerName: 'Seller GmbH',
          sourceValueEur: item.sale_price || item.price,
        }),
        purchaseRoute: purchasePolicy.PURCHASE_ROUTES.AVAILABILITY_REQUEST,
        escrowRequired: false, reasonCodes: ['availability_required'],
      }),
    },
  };
  const source = readFileSync(new URL('../src/actions/orders.js', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  compileFunction(compiled, ['require', 'module', 'exports'])((name) => {
    assert.ok(name in imports, name); return imports[name];
  }, module, module.exports);
  return { ...module.exports, reads, writes, alerts, confirmations, access, tables, get rateCalls() { return rateCalls; } };
}

const request = { productId: 'watch', shippingDetails: { fullName: 'Buyer', street: 'Example 1', city: 'Berlin', country: 'DE', postalCode: '10115' }, email: 'buyer@example.test', billingDetails: { fullName: 'Buyer', street: 'Example 1', city: 'Praha', postalCode: '18600', country: 'CZ' }, idempotencyKey: 'checkout-reference', locale: 'cs', expectedPrice: 19360, expectedCurrency: 'CZK', expectedPurchaseRoute: 'availability_request', expectedSellerKey: 'dealer:dealer' };

test('retired storefront locales cannot start another order or reserve inventory', async () => {
  for (const locale of ['cs', 'en']) {
    const fixture = checkout();
    const response = await fixture.createOrder({ ...request, locale });
    assert.equal(response.ok, false);
    assert.equal(fixture.writes.length, 0);
    assert.equal(fixture.rateCalls, 0);
  }
});

test('checkout records the exact reviewed EUR price and keeps the destination country', async () => {
  const fixture = checkout();
  const response = await fixture.createOrder({ ...request, locale: 'de', expectedPrice: 800, expectedCurrency: 'EUR' });
  assert.equal(response.ok, true);
  assert.equal(response.order.totalAmount, 800);
  assert.equal(response.order.currency, 'EUR');
  const row = fixture.writes.find(({ table }) => table === 'orders').value;
  assert.equal(row.shipping_address.country, 'DE');
  assert.equal(row.products[0].conversion, undefined);
  assert.equal(row.purchase_status, 'pending');
  assert.equal(row.purchase_route, 'manual_review');
  assert.equal(row.inventory_reserved, false);
  assert.equal(row.reservation_expires_at, null);
  assert.equal(row.purchase_policy_snapshot.payment_due, false);
  assert.equal(response.order.purchaseStatus, 'awaiting_seller_confirmation');
  assert.equal(response.order.availabilityRequest, true);
  assert.equal(response.order.sellerPaymentInstructions, '');
  assert.equal(response.order.dealerName, 'Seller GmbH');
  assert.equal(response.order.customerEmail, request.email);
  assert.equal(response.order.billingDetails.city, 'Praha');
  assert.equal(fixture.tables.products[0].stock_quantity, 1);
  assert.ok(fixture.writes.every(write => ['orders', 'kariv_checkout_contacts', 'customers'].includes(write.table)));
  assert.equal(fixture.confirmations[0][1], '/portal/orders/' + row.id);
  assert.equal(fixture.confirmations[0][3], true);
  assert.equal(fixture.rateCalls, 0);
});

test('legacy foreign-currency watches cannot be charged in euros or reserve stock', async () => {
  for (const currency of ['USD', 'CZK', 'CHF']) {
    const fixture = checkout({ watch: { ...product, currency } });
    const response = await fixture.createOrder({ ...request, locale: 'de', expectedPrice: 800, expectedCurrency: 'EUR' });
    assert.equal(response.code, 'UNSUPPORTED_CURRENCY');
    assert.equal(fixture.writes.length, 0);
    assert.equal(fixture.rateCalls, 0);
  }
});

test('invalid checkout language, wrong expected currency, and unavailable stock cannot create an order', async () => {
  for (const override of [{ locale: 'cz' }, { expectedCurrency: 'CZK' }, { expectedPrice: 1 }, { expectedPrice: '19360' }, { idempotencyKey: '' }]) {
    const fixture = checkout();
    assert.equal((await fixture.createOrder({ ...request, locale: 'de', expectedPrice: 800, expectedCurrency: 'EUR', ...override })).ok, false);
    assert.equal(fixture.writes.length, 0);
  }
  for (const override of [{ status: 'draft' }, { stock_quantity: 0 }]) {
    const fixture = checkout({ watch: { ...product, ...override } });
    assert.equal((await fixture.createOrder({ ...request, locale: 'de', expectedPrice: 800, expectedCurrency: 'EUR' })).ok, false);
    assert.equal(fixture.rateCalls, 0);
    assert.equal(fixture.writes.length, 0);
  }
});

test('retrying a completed order preserves its original CZK amount even after the rate changes', async () => {
  const fixture = checkout({ rates: null, existing: {
    id: 'existing-order', store_id: 'kariv', buyer_user_id: 'buyer', dealer_user_id: 'dealer',
    total_amount: 19000, currency: 'CZK', products: [{ product_id: 'watch', price: 19000, currency: 'CZK', quantity: 1 }],
    escrow_status: 'pending_review', payment_method: 'bank_transfer',
  } });
  const response = await fixture.createOrder(request);
  assert.equal(response.ok, true);
  assert.equal(response.order.totalAmount, 19000);
  assert.equal(response.order.currency, 'CZK');
  assert.equal(fixture.rateCalls, 0);
  assert.equal(fixture.writes.length, 0);
});

const germanRequest = { ...request, locale: 'de', expectedPrice: 800, expectedCurrency: 'EUR' };

test('only the guest holding the private receipt link may restore access, with no key in staff alerts or storage', async () => {
  const fixture = checkout({ guest: true });
  const result = await fixture.createOrder({ ...germanRequest, guestAccessKey });
  assert.equal(result.ok, true);
  const id = result.order.id;
  assert.equal(result.guestOrderPath, '/guest-order/' + id + '#' + guestAccessKey);
  assert.equal(fixture.confirmations[0][1], result.guestOrderPath);
  assert.deepEqual(fixture.alerts, [[id]]);
  assert.ok(!JSON.stringify(fixture.tables).includes(guestAccessKey));
  fixture.access.clear();
  assert.equal(await fixture.getGuestReceipt(id), null);
  assert.equal(await fixture.restoreGuestOrderAccess(id, 'b'.repeat(64)), false);
  assert.equal(await fixture.restoreGuestOrderAccess(id, guestAccessKey), true);
  const receipt = await fixture.getGuestReceipt(id);
  assert.equal(receipt.order.availabilityRequest, true);
  assert.equal(receipt.order.sellerPaymentInstructions, '');
  assert.equal(receipt.order.inventoryReserved, false);
});

test('a failed contact write or final submission resumes the same staged request exactly once', async () => {
  for (const failOnce of ['kariv_checkout_contacts.upsert', 'orders.update']) {
    const fixture = checkout({ failOnce });
    assert.equal((await fixture.createOrder(germanRequest)).ok, false);
    const staged = fixture.tables.orders[0];
    assert.equal(staged.purchase_status, 'pending');
    assert.equal(staged.inventory_reserved, false);
    assert.deepEqual(fixture.confirmations, []);
    assert.deepEqual(fixture.alerts, []);
    if (failOnce === 'orders.update') {
      const changed = await fixture.createOrder({ ...germanRequest, email: 'other@example.test' });
      assert.equal(changed.ok, false);
      assert.equal(fixture.tables.kariv_checkout_contacts[0].email, germanRequest.email);
      assert.equal(staged.purchase_status, 'pending');
    }
    const resumed = await fixture.createOrder(germanRequest);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.order.id, staged.id);
    assert.equal(staged.purchase_status, 'awaiting_seller_confirmation');
    const replay = await fixture.createOrder({ ...germanRequest, expectedPrice: 1, email: 'other@example.test' });
    assert.equal(replay.ok, true);
    assert.equal(replay.order.customerEmail, germanRequest.email);
    assert.equal(replay.order.totalAmount, 800);
    assert.equal(replay.order.id, resumed.order.id);
    assert.equal(fixture.tables.orders.length, 1);
    assert.equal(fixture.tables.kariv_checkout_contacts.length, 1);
    assert.equal(fixture.confirmations.length, 1);
    assert.equal(fixture.alerts.length, 1);
  }
});

test('concurrent retries produce one unpaid request and one receipt', async () => {
  const fixture = checkout({ guest: true });
  const results = await Promise.all([1, 2].map(() => fixture.createOrder({ ...germanRequest, guestAccessKey })));
  assert.ok(results.every(result => result.ok));
  assert.equal(results[0].guestOrderPath, results[1].guestOrderPath);
  assert.equal(fixture.tables.orders.length, 1);
  assert.equal(fixture.tables.orders[0].inventory_reserved, false);
  assert.equal(fixture.alerts.length, 1);
  assert.equal(fixture.confirmations.length, 1);
});

test('a changed price, seller, stale payment route or exhausted request quota prevents writes', async () => {
  for (const [override, code] of [
    [{ expectedPrice: 500 }, 'PRICE_CHANGED'],
    [{ expectedSellerKey: 'dealer:other' }, 'PURCHASE_ROUTE_CHANGED'],
    [{ expectedPurchaseRoute: 'escrow' }, undefined],
  ]) {
    const fixture = checkout();
    const response = await fixture.createOrder({ ...germanRequest, ...override });
    assert.equal(response.ok, false);
    assert.equal(response.code, code);
    assert.deepEqual(fixture.writes, []);
  }
  const limited = checkout({ requestCount: 3 });
  assert.equal((await limited.createOrder(germanRequest)).ok, false);
  assert.deepEqual(limited.writes, []);
});

test('dealer cannot accept a request as a sale, while staff confirmation leaves it unpaid and buyer can withdraw', async () => {
  const fixture = checkout({ guest: true });
  const { order } = await fixture.createOrder({ ...germanRequest, guestAccessKey });
  const id = order.id;
  for (const action of [fixture.acceptProtectedDealerOrder, fixture.acceptDirectDealerOrder]) {
    assert.equal((await action(id)).ok, false);
  }
  assert.equal((await fixture.confirmOrderAvailability(id, 'IBAN TEST')).ok, false);
  const confirmed = await fixture.confirmOrderAvailability(id, 'Dealer email 123');
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.order.confirmationReference, 'Dealer email 123');
  assert.equal(confirmed.order.inventoryReserved, false);
  assert.equal(confirmed.order.invoiceIssued, false);
  assert.equal((await fixture.confirmOrderAvailability(id, 'second')).ok, false);
  const { order: buyer } = await fixture.getGuestReceipt(id);
  assert.equal(buyer.availabilityConfirmed, true);
  assert.equal(buyer.confirmationReference, undefined);
  assert.equal(buyer.sellerPaymentInstructions, '');
  assert.equal((await fixture.selectPaymentMethod(id, 'bank_transfer')).ok, false);
  const cancelled = await fixture.cancelMyUnpaidOrder(id);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.order.escrowStatus, 'cancelled');
  assert.equal((await fixture.confirmOrderAvailability(id, 'after-close')).ok, false);
  assert.equal(fixture.tables.products[0].stock_quantity, 1);
});

test('staff and dealer cancellation close only open requests, without exposing billing data to dealers', async () => {
  for (const action of ['cancelAvailabilityRequest', 'declineDealerOrder']) {
    const fixture = checkout();
    const { order } = await fixture.createOrder(germanRequest);
    const result = await fixture[action](order.id);
    assert.equal(result.ok, true);
    assert.equal(result.order.purchaseStatus, 'cancelled');
    assert.equal((await fixture[action](order.id)).ok, false);
    if (action === 'declineDealerOrder') {
      assert.equal(result.order.billingDetails, null);
      assert.equal(result.order.customerEmail, '');
      assert.equal(result.order.shippingDetails, null);
    }
    assert.equal(fixture.tables.products[0].stock_quantity, 1);
  }
});
