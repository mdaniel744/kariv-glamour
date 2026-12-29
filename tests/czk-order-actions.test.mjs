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
const product = { id: 'watch', store_id: 'kariv', name: 'Watch', updated_at:'2026-12-28T00:00:00Z', price: 1000, sale_price: 800, currency: 'EUR', stock_quantity: 1, status: 'active', dealer_id: 'dealer', images: [], brands: { name: 'Rolex' } };

const guestAccessKey = 'a'.repeat(64);
function checkout({ watch = product, rates = snapshot, existing = null, guest = false, failOnce = '', requestCount = 0 } = {}) {
  const reads = [], reservations = [];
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
    async rpc(name, args) {
      assert.equal(name,'reserve_kariv_invoice_order');
      assert.equal(args.p_policy.purchase_route,'invoice_order');
      assert.equal(args.p_product_updated_at, watch.updated_at);
      reservations.push(args);
      const existingRow = tables.orders.find(r => r.idempotency_key === args.p_idempotency_key &&
        r.store_id === args.p_store_id && r.buyer_user_id === args.p_buyer_user_id);
      if (existingRow) return {data:existingRow.id,error:null};
      if (failOnce === 'reservation') {
        failOnce = '';
        return {data:null, error:{code:'K0002'}};
      }
      const id = '12345678-1234-4000-8000-123456789012';
      tables.products[0].stock_quantity--;
      tables.orders.push({id, store_id:args.p_store_id, buyer_user_id:args.p_buyer_user_id,
        dealer_user_id:args.p_dealer_user_id, idempotency_key:args.p_idempotency_key,
        total_amount:args.p_source_value_eur, currency:'EUR', products:[args.p_line_item], payment_method:'bank_transfer',
        escrow_status:'pending_review', purchase_status:'awaiting_seller_confirmation', purchase_route:'manual_review',
        purchase_policy_version:4, inventory_reserved:true, reservation_expires_at:null, shipping_address:args.p_shipping_address,
        purchase_policy_snapshot:{...args.p_policy,origin:'invoice_order',purchase_route:'manual_review',payment_due:false}});
      tables.kariv_checkout_contacts.push({order_id:id,store_id:args.p_store_id,email:args.p_email,billing_address:args.p_billing_address});
      if (failOnce === 'lost-response') {
        failOnce = '';
        return {data:null, error:{code:'timeout'}};
      }
      return {data:id,error:null};
    },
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
      getGuestOrderBuyer: guestBuyer, getOrderBuyer: async id => guest ? guestBuyer(id) : {id:'buyer'},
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
        purchaseRoute: purchasePolicy.PURCHASE_ROUTES.INVOICE_ORDER,
        escrowRequired: false, reasonCodes: ['invoice_before_dispatch'],
      }),
    },
  };
  const source = readFileSync(new URL('../src/actions/orders.js', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  compileFunction(compiled, ['require', 'module', 'exports'])((name) => {
    assert.ok(name in imports, name); return imports[name];
  }, module, module.exports);
  return { ...module.exports, reads, writes, reservations, alerts, confirmations, access, tables, get rateCalls() { return rateCalls; } };
}

const request = { productId: 'watch', shippingDetails: { fullName: 'Buyer', street: 'Example 1', city: 'Berlin', country: 'DE', postalCode: '10115' }, email: 'buyer@example.test', billingDetails: { fullName: 'Buyer', street: 'Example 1', city: 'Praha', postalCode: '18600', country: 'CZ' }, idempotencyKey: 'checkout-reference', locale: 'cs', expectedPrice: 19360, expectedCurrency: 'CZK', expectedPurchaseRoute: 'invoice_order', expectedSellerKey: 'dealer:dealer', expectedSellerName:'Seller GmbH' };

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
  const row = fixture.tables.orders[0];
  assert.equal(fixture.reservations.length,1);
  assert.equal(row.shipping_address.country, 'DE');
  assert.equal(row.products[0].conversion, undefined);
  assert.equal(row.purchase_status, 'awaiting_seller_confirmation');
  assert.equal(row.purchase_route, 'manual_review');
  assert.equal(row.inventory_reserved, true);
  assert.equal(row.reservation_expires_at, null);
  assert.equal(row.purchase_policy_snapshot.payment_due, false);
  assert.equal(response.order.purchaseStatus, 'awaiting_seller_confirmation');
  assert.equal(response.order.availabilityRequest, false);
  assert.equal(response.order.invoiceOrder, true);
  assert.equal(response.order.sellerPaymentInstructions, '');
  assert.equal(response.order.dealerName, 'Seller GmbH');
  assert.equal(response.order.customerEmail, request.email);
  assert.equal(response.order.billingDetails.city, 'Praha');
  assert.equal(fixture.tables.products[0].stock_quantity, 0);
  assert.ok(fixture.writes.every(write => ['orders', 'kariv_checkout_contacts', 'customers'].includes(write.table)));
  assert.equal(fixture.confirmations[0][1], '/portal/orders/' + row.id);
  assert.equal(fixture.confirmations[0][3], false);
  assert.equal(fixture.confirmations[0][4].invoiceOrder, true);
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

test('old CZK orders remain viewable at their historical amount but cannot replay as new invoice orders', async () => {
  const fixture = checkout({ rates: null, existing: {
    id: 'existing-order', store_id: 'kariv', buyer_user_id: 'buyer', dealer_user_id: 'dealer',
    total_amount: 19000, currency: 'CZK', products: [{ product_id: 'watch', price: 19000, currency: 'CZK', quantity: 1 }],
    escrow_status: 'pending_review', payment_method: 'bank_transfer',
  } });
  const response = await fixture.createOrder(request);
  assert.equal(response.ok, false);
  const order = await fixture.getMyOrder('existing-order');
  assert.equal(order.totalAmount, 19000);
  assert.equal(order.currency, 'CZK');
  assert.equal(order.invoiceOrder, false);
  assert.equal(fixture.reservations.length, 0);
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
  assert.deepEqual(fixture.alerts, [[id,true]]);
  assert.equal(fixture.reservations[0].p_guest_network, 'network');
  assert.ok(!JSON.stringify(fixture.tables).includes(guestAccessKey));
  fixture.access.clear();
  assert.equal(await fixture.getGuestReceipt(id), null);
  assert.equal(await fixture.restoreGuestOrderAccess(id, 'b'.repeat(64)), false);
  assert.equal(await fixture.restoreGuestOrderAccess(id, guestAccessKey), true);
  const receipt = await fixture.getGuestReceipt(id);
  assert.equal(receipt.order.availabilityRequest, false);
  assert.equal(receipt.order.invoiceOrder, true);
  assert.equal(receipt.order.sellerPaymentInstructions, '');
  assert.equal(receipt.order.inventoryReserved, true);
});

test('guest retry after an RPC failure or lost response reserves once and keeps the original contact', async () => {
  for (const failOnce of ['reservation', 'lost-response']) {
    const fixture = checkout({ guest:true, failOnce });
    const attempt = {...germanRequest, guestAccessKey};
    const first = await fixture.createOrder(attempt);
    assert.equal(first.ok, false);
    assert.equal(fixture.tables.orders.length, failOnce === 'reservation' ? 0 : 1);
    assert.deepEqual(fixture.confirmations, []);
    assert.deepEqual(fixture.alerts, []);
    const resumed = await fixture.createOrder(attempt);
    assert.equal(resumed.ok, true);
    const replay = await fixture.createOrder({...attempt, email:'other@example.test'});
    assert.equal(replay.order.customerEmail, germanRequest.email);
    assert.equal(replay.order.totalAmount, 800);
    assert.equal(replay.order.id, resumed.order.id);
    assert.equal(replay.guestOrderPath, resumed.guestOrderPath);
    assert.equal(fixture.tables.orders.length,1);
    assert.equal(fixture.tables.products[0].stock_quantity,0);
    assert.equal(fixture.tables.kariv_checkout_contacts.length,1);
    assert.equal(fixture.confirmations.length,1);
    assert.equal(fixture.alerts.length,1);
  }
});

test('concurrent retries produce one invoice order, one reservation and one receipt', async () => {
  const fixture = checkout({ guest: true });
  const results = await Promise.all([1, 2].map(() => fixture.createOrder({ ...germanRequest, guestAccessKey })));
  assert.ok(results.every(result => result.ok));
  assert.equal(results[0].guestOrderPath, results[1].guestOrderPath);
  assert.equal(fixture.tables.orders.length, 1);
  assert.equal(fixture.tables.orders[0].inventory_reserved, true);
  assert.equal(fixture.tables.products[0].stock_quantity, 0);
  assert.equal(fixture.alerts.length, 1);
  assert.equal(fixture.confirmations.length, 1);
});

test('a changed price, seller, stale payment route or exhausted request quota prevents writes', async () => {
  for (const [override, code] of [
    [{ expectedPrice: 500 }, 'PRICE_CHANGED'],
    [{ expectedSellerKey: 'dealer:other' }, 'PURCHASE_ROUTE_CHANGED'],
    [{ expectedSellerName:'Renamed GmbH' }, 'PURCHASE_ROUTE_CHANGED'],
    [{ expectedSellerName:undefined }, 'PURCHASE_ROUTE_CHANGED'],
    [{ expectedPurchaseRoute:'availability_request' }, undefined],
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

function legacyRequest(guest = false) {
  const id = '12345678-1234-4000-8000-123456789013';
  const fixture = checkout({guest, existing:{
    id, store_id:'kariv', buyer_user_id:guest ? 'guest1' : 'buyer', dealer_user_id:'dealer',
    products:[{product_id:'watch', price:800, quantity:1, currency:'EUR'}], total_amount:800, currency:'EUR',
    purchase_route:'manual_review', purchase_policy_version:4, purchase_status:'awaiting_seller_confirmation',
    escrow_status:'pending_review', inventory_reserved:false, payment_reference:null, payment_method:'bank_transfer',
    purchase_policy_snapshot:{origin:'availability_request',seller_name:'Seller GmbH',payment_due:false},
  }});
  fixture.tables.kariv_checkout_contacts.push({store_id:'kariv',order_id:id,email:request.email,billing_address:request.billingDetails});
  if (guest) fixture.access.set(id,guestAccessKey);
  return {fixture,id};
}

test('a historical request cannot be resubmitted as a binding order, even with its original idempotency key', async () => {
  const {fixture,id} = legacyRequest();
  assert.equal((await fixture.createOrder(germanRequest)).ok,false);
  assert.equal((await fixture.createOrder({...germanRequest,expectedPurchaseRoute:'availability_request'})).ok,false);
  const original = await fixture.getMyOrder(id);
  assert.equal(original.availabilityRequest,true);
  assert.equal(original.invoiceOrder,false);
  assert.equal(fixture.reservations.length,0);
  assert.deepEqual(fixture.writes,[]);
  assert.deepEqual(fixture.confirmations,[]);
});

test('dealer cannot accept a request as a sale, while staff confirmation leaves it unpaid and buyer can withdraw', async () => {
  const {fixture,id} = legacyRequest(true);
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
    const {fixture,id} = legacyRequest();
    const result = await fixture[action](id);
    assert.equal(result.ok, true);
    assert.equal(result.order.purchaseStatus, 'cancelled');
    assert.equal((await fixture[action](id)).ok, false);
    if (action === 'declineDealerOrder') {
      assert.equal(result.order.billingDetails, null);
      assert.equal(result.order.customerEmail, '');
      assert.equal(result.order.shippingDetails, null);
    }
    assert.equal(fixture.tables.products[0].stock_quantity, 1);
  }
});
