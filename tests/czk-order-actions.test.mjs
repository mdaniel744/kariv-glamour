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

function checkout({ watch = product, rates = snapshot, existing = null } = {}) {
  // Copy defensively: the stock-claim update mutates this object in place,
  // and callers that omit `watch` all share the same module-level `product`
  // reference by default.
  watch = { ...watch };
  const reads = [];
  const writes = [];
  let createdOrder = null;
  let rateCalls = 0;
  const client = {
    async rpc(name, args) {
      assert.equal(name, 'reserve_kariv_escrow_order');
      createdOrder = {
        id: '12345678-order',
        store_id: args.p_store_id,
        buyer_user_id: args.p_buyer_user_id,
        dealer_user_id: args.p_dealer_user_id,
        products: [args.p_line_item],
        total_amount: args.p_line_item.price,
        currency: args.p_line_item.currency,
        payment_method: 'bank_transfer',
        escrow_status: 'dealer_accepted',
        purchase_route: 'escrow',
        purchase_status: 'awaiting_payment',
        buyer_selected_protection: false,
        purchase_policy_version: 4,
        purchase_policy_snapshot: args.p_policy,
        shipping_status: 'not_shipped',
        shipping_address: args.p_shipping_address,
        idempotency_key: args.p_idempotency_key,
        inventory_reserved: true,
      };
      writes.push({ table: 'orders', value: createdOrder });
      return { data: createdOrder.id, error: null };
    },
    from(table) {
      const query = {
        filters: [], value: null, operation: 'read',
        select() { return this; }, in() { return this; }, eq(field, value) { this.filters.push([field, value]); return this; },
        order() { return this; }, limit() { return this; },
        insert(value) { this.operation = 'insert'; this.value = value; return this; },
        upsert(value) { this.operation = 'upsert'; this.value = value; return this; },
        update(value) { this.operation = 'update'; this.value = value; return this; },
        async maybeSingle() {
          reads.push({ table, filters: this.filters });
          if (table === 'products') {
            if (this.operation === 'update') {
              const matches = this.filters.every(([key, value]) => watch[key] === value);
              if (!matches) return { data: null, error: null };
              Object.assign(watch, this.value);
              writes.push({ table, value: this.value });
              return { data: watch, error: null };
            }
            return { data: watch, error: null };
          }
          if (table === 'orders') return { data: existing || createdOrder, error: null };
          throw new Error('Unexpected read ' + table);
        },
        async single() {
          return query.maybeSingle();
        },
        then(resolve) {
          if (table === 'products' && this.operation === 'update') {
            const matches = this.filters.every(([key, value]) => watch[key] === value);
            if (matches) { Object.assign(watch, this.value); writes.push({ table, value: this.value }); }
            return Promise.resolve({ data: null, error: null }).then(resolve);
          }
          if (this.operation !== 'read') writes.push({ table, value: this.value });
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return query;
    },
  };
  const imports = {
    '@/lib/checkoutTerms': checkoutTerms,
    '@/lib/shipping': shipping,
    '@/lib/orderBuyer': { guestBuyerId: () => null },
    '@/lib/guestOrderEmail': {},
    './publicProducts.js': { readPublicProducts: async () => [{ productTitle_de: 'Uhr', dealerId: watch.dealer_id }] },
    '@/lib/supabaseAdmin': { supabaseAdmin: client },
    '@/lib/serverAuth': { getCurrentUser: async () => ({ id: 'buyer', emailVerified: true }), requireDealer() {}, requireAdmin() {} },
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
      getProductPurchasePolicy: async (item, { buyerRequestsProtection = false } = {}) => purchasePolicy.evaluatePurchasePolicy({
        dealerId: item.dealer_id || null,
        platformEscrowPaymentReady: true, sellerApproved: Boolean(item.dealer_id),
        sourceValueEur: item.sale_price || item.price,
        buyerRequestsProtection,
      }),
    },
  };
  const source = readFileSync(new URL('../src/actions/orders.js', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  compileFunction(compiled, ['require', 'module', 'exports'])((name) => {
    assert.ok(name in imports, name); return imports[name];
  }, module, module.exports);
  return { createOrder: module.exports.createOrder, reads, writes, get rateCalls() { return rateCalls; } };
}

const request = { productId: 'watch', shippingDetails: { fullName: 'Buyer', street: 'Example 1', city: 'Berlin', country: 'DE', postalCode: '10115' }, email: 'buyer@example.test', billingDetails: { fullName: 'Buyer', street: 'Example 1', city: 'Praha', postalCode: '18600', country: 'CZ' }, idempotencyKey: 'checkout-reference', locale: 'cs', expectedPrice: 19360, expectedCurrency: 'CZK', expectedPurchaseRoute: 'escrow', expectedSellerKey: 'dealer:dealer' };

test('retired storefront locales cannot start another order or reserve inventory', async () => {
  for (const locale of ['cs', 'en']) {
    const fixture = checkout();
    const response = await fixture.createOrder({ ...request, locale });
    assert.equal(response.ok, false);
    assert.equal(fixture.writes.length, 0);
    assert.equal(fixture.rateCalls, 0);
  }
});

test('checkout charges the exact reviewed EUR price and keeps the destination country', async () => {
  const fixture = checkout();
  const response = await fixture.createOrder({ ...request, locale: 'de', expectedPrice: 800, expectedCurrency: 'EUR' });
  assert.equal(response.ok, true);
  assert.equal(response.order.totalAmount, 800);
  assert.equal(response.order.currency, 'EUR');
  const row = fixture.writes.find(({ table }) => table === 'orders').value;
  assert.equal(row.shipping_address.country, 'DE');
  assert.equal(row.products[0].conversion, undefined);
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
