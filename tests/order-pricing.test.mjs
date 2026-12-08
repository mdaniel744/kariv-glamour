import * as checkoutTerms from '../src/lib/checkoutTerms.js';
import * as shipping from '../src/lib/shipping.js';
import { resolveListingDealerId } from '../src/lib/marketplaceDealers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as productMerchant from '../src/lib/productMerchant.js';
import * as orderShaping from '../src/lib/orderShaping.js';
import * as escrowConstants from '../src/lib/escrowConstants.js';
import * as currencyConversion from '../src/lib/currencyConversion.js';
import * as purchasePolicy from '../src/lib/purchasePolicy.js';

// Execute the real server action with an entirely in-memory database and auth
// boundary. This cannot access Supabase, write an order or contact a customer.
const { outputText } = ts.transpileModule(readFileSync(new URL('../src/actions/orders.js', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const baseProduct = {
  id: 'watch', store_id: 'kariv', dealer_id: 'dealer-1', status: 'active', stock_quantity: 1,
  name: 'Watch', price: 3000, sale_price: 2500, currency: 'EUR', brands: { name: 'Example' },
};

function fixture({ product = baseProduct, existing = null, signedIn = true, emailVerified = true, policyResolver = null, published = true, reservationError = null } = {}) {
  // Copy defensively: the stock-claim update below mutates this object in
  // place, and callers that omit `product` all share the same baseProduct
  // reference by default. Without this, one test's claimed stock would leak
  // into every later test that also relies on the default.
  product = { ...product };
  const writes = [];
  const reads = [];
  const rpcCalls = [];
  const policyCalls = [];
  let createdOrder = null;
  let authCalls = 0;
  const database = {
    async rpc(name, args) {
      assert.equal(name, 'reserve_kariv_escrow_order');
      rpcCalls.push({ name, args });
      if (reservationError) return { data: null, error: reservationError };
      product.stock_quantity--;
      writes.push({ table: 'products', row: { ...product } });
      createdOrder = {
        id: 'order-1',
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
      writes.push({ table: 'orders', row: createdOrder });
      return { data: createdOrder.id, error: null };
    },
    from(table) {
      const filters = [];
      let inserted;
      let pendingUpdate = null;
      const query = {
        select() { return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        is(key, value) { filters.push([key, value]); return query; },
        in() { return query; },
        order() { return query; },
        limit() { return query; },
        update(patch) { pendingUpdate = patch; return query; },
        async maybeSingle() {
          reads.push({ table, filters: [...filters] });
          const row = table === 'products' ? product : table === 'orders' ? (existing || createdOrder) : null;
          const matches = Boolean(row) && filters.every(([key, value]) => row[key] === value);
          if (pendingUpdate) {
            if (!matches) return { data: null, error: null };
            Object.assign(row, pendingUpdate);
            writes.push({ table, row: { ...row } });
            return { data: row, error: null };
          }
          return { data: matches ? row : null, error: null };
        },
        insert(row) { inserted = { id: 'order-1', ...row }; writes.push({ table, row }); return query; },
        async single() { return query.maybeSingle(); },
        async upsert(row) { writes.push({ table, row }); return { error: null }; },
        then(resolve, reject) {
          if (pendingUpdate && table === 'products') {
            const matches = Boolean(product) && filters.every(([key, value]) => product[key] === value);
            if (matches) {
              Object.assign(product, pendingUpdate);
              writes.push({ table, row: { ...product } });
            }
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          if (!['order_messages','kariv_checkout_contacts','order_payment_instructions'].includes(table)) throw new Error(`Unexpected fixture query ${table}`);
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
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
    './publicProducts.js': { readPublicProducts: async () => published && product ? [{ productTitle_de: 'Uhr', dealerId: resolveListingDealerId(product) }] : [] },
    '@/lib/supabaseAdmin': { supabaseAdmin: database },
    '@/lib/serverAuth': {
      getCurrentUser: async () => { authCalls++; return signedIn ? { id: 'buyer', emailVerified } : null; },
      requireDealer: () => { throw new Error('Unexpected dealer operation'); },
      requireAdmin: () => { throw new Error('Unexpected admin operation'); },
    },
    '@/lib/supabaseData': { STORE_ID: 'kariv' },
    '@/lib/catalogTranslations': { loadCatalogTranslations: async () => ({}) },
    '@/lib/orderIdentities': { loadIdentities: async () => new Map() },
    '@/lib/orderShaping': orderShaping,
    '@/lib/escrowConstants': escrowConstants,
    '@/lib/productMerchant': productMerchant,
    '@/lib/currencyConversion': currencyConversion,
    '@/lib/exchangeRatesServer': { getCzkExchangeRates: async () => { throw new Error('English checkout must not fetch exchange rates'); } },
    '@/lib/purchasePolicy': purchasePolicy,
    '@/lib/purchasePolicyServer': {
      getProductPurchasePolicy: async (watch, options = {}) => {
        policyCalls.push({ watch, options });
        const regularPrice = Number(watch.price);
        const candidateSalePrice = Number(watch.sale_price);
        const currentSourcePrice = Number.isFinite(candidateSalePrice) && candidateSalePrice > 0 && candidateSalePrice < regularPrice
          ? candidateSalePrice
          : regularPrice;
        return policyResolver
          ? policyResolver(watch, options)
          : purchasePolicy.evaluatePurchasePolicy({
            dealerId: resolveListingDealerId(watch),
            platformEscrowPaymentReady: true, sellerApproved: Boolean(resolveListingDealerId(watch)),
            sourceValueEur: currentSourcePrice,
            buyerRequestsProtection: options.buyerRequestsProtection,
          });
      },
    },
  };
  const module = { exports: {} };
  compileFunction(outputText, ['require', 'module', 'exports'])((specifier) => {
    assert.ok(specifier in imports, `Unmocked dependency ${specifier}`);
    return imports[specifier];
  }, module, module.exports);
  return { createOrder: module.exports.createOrder, reads, writes, rpcCalls, policyCalls, authCalls: () => authCalls };
}

const input = { productId: 'watch', shippingDetails: { fullName: 'Test buyer', street: 'Example 1', city: 'Berlin', postalCode: '10115', country: 'DE' }, email: 'buyer@example.test', billingDetails: { fullName: 'Test buyer', street: 'Example 1', city: 'Zurich', postalCode: '8001', country: 'CH' }, idempotencyKey: 'test-key', locale: 'de', expectedPrice: 2500, expectedCurrency: 'EUR', expectedPurchaseRoute: 'escrow', expectedSellerKey: 'dealer:dealer-1' };

test('real order action snapshots the shared validated current price and recorded currency', async () => {
  for (const [sale_price, expected] of [[2500, 2500], [null, 3000], [0, 3000], [-20, 3000], [4000, 3000], [3000, 3000]]) {
    const f = fixture({ product: { ...baseProduct, sale_price } });
    const result = await f.createOrder({ ...input, expectedPrice: expected, total: 1, price: 1, currency: 'USD' });
    assert.equal(result.ok, true);
    const row = f.writes.find(({ table }) => table === 'orders').row;
    assert.equal(row.total_amount, expected);
    assert.equal(row.products[0].price, expected);
    assert.equal(row.currency, 'EUR');
    assert.equal(row.products[0].currency, 'EUR');
    assert.equal(row.buyer_user_id, 'buyer');
    assert.equal(row.store_id, 'kariv');
    assert.equal(row.payment_method, 'bank_transfer');
    assert.equal(row.escrow_status, 'dealer_accepted');
    assert.equal(row.purchase_route, 'escrow');
    assert.equal(row.purchase_status, 'awaiting_payment');
    assert.equal(row.purchase_policy_version, purchasePolicy.PURCHASE_POLICY_VERSION);
    assert.equal(row.purchase_policy_snapshot.purchase_route, 'escrow');
    assert.equal(row.products[0].vat_rate, 19);
    assert.equal(Math.round(row.products[0].net_amount * 100) + Math.round(row.products[0].vat_amount * 100), expected * 100);
    assert.equal(row.shipping_address.country, 'DE');
    assert.equal(row.shipping_address.deliveryEstimate.countryCode, 'DE');
    assert.equal(row.shipping_address.deliveryEstimate.transitMinDays, 1);
    assert.equal(row.shipping_address.deliveryEstimate.transitMaxDays, 3);
    // The atomic stock claim below reserves the unit up front, so cancelling
    // an unpaid order can correctly give it back via the existing
    // cancel_kariv_order_before_payment RPC, which checks this flag.
    assert.equal(row.inventory_reserved, true);
    const stockClaim = f.writes.find(({ table }) => table === 'products');
    assert.ok(stockClaim, 'the order product row must be atomically decremented');
    assert.equal(stockClaim.row.stock_quantity, 0);
    assert.equal(f.rpcCalls.length, 1);
    assert.equal(result.order.totalAmount, expected);
    assert.equal(result.order.currency, 'EUR');
    assert.equal(f.authCalls(), 1);
    assert.deepEqual(f.reads.find(({ table }) => table === 'products').filters, [['id', 'watch'], ['store_id', 'kariv']]);
  }
});

test('invalid offers fail before any order or profile write', async () => {
  for (const updates of [{ price: null }, { price: 0 }, { price: -1 }, { price: 'broken' }, { currency: 'not currency' }]) {
    const f = fixture({ product: { ...baseProduct, ...updates } });
    const result = await f.createOrder(input);
    assert.equal(result.ok, false);
    assert.match(result.error, /gültiger Kaufpreis/);
    assert.equal(f.writes.length, 0);
  }
});

test('active status, stock, tenant scope and guest capability boundaries still protect order creation', async () => {
  for (const updates of [{ status: 'draft' }, { stock_quantity: 0 }, { store_id: 'other-store' }]) {
    const f = fixture({ product: { ...baseProduct, ...updates } });
    assert.equal((await f.createOrder(input)).ok, false);
    assert.equal(f.writes.length, 0);
  }
  const f = fixture({ signedIn: false });
  assert.equal((await f.createOrder(input)).ok, false);
  assert.equal(f.reads.length, 0);
  assert.equal(f.writes.length, 0);
});

test('a one-off watch cannot be sold twice: the second order sees it already claimed', async () => {
  const f = fixture({ product: { ...baseProduct, stock_quantity: 1 } });
  const first = await f.createOrder({ ...input, idempotencyKey: 'buyer-one' });
  assert.equal(first.ok, true);
  const second = await f.createOrder({ ...input, idempotencyKey: 'buyer-two' });
  assert.equal(second.ok, false);
  assert.match(second.error, /bereits verkauft/);
  assert.equal(f.writes.filter(({ table }) => table === 'orders').length, 1);
});

test('a signed-in buyer can place an ordinary order without an extra email-verification gate', async () => {
  const f = fixture({ emailVerified: false });
  const result = await f.createOrder(input);
  assert.equal(result.ok, true);
  assert.equal(f.reads.some(({ table }) => table === 'products'), true);
  assert.equal(f.rpcCalls.length, 1);
  assert.ok(f.writes.some(({ table }) => table === 'orders'));
});

test('replaying an existing order returns its historical amount without repricing or new writes', async () => {
  const existing = {
    id: 'existing-order', store_id: 'kariv', buyer_user_id: 'buyer', idempotency_key: 'test-key',
    total_amount: 2750, currency: 'GBP', products: [{ product_id: 'watch', title: 'Original watch', price: 2750, currency: 'GBP', quantity: 1 }],
  };
  const f = fixture({ existing, product: { ...baseProduct, price: 9000 } });
  const result = await f.createOrder(input);
  assert.equal(result.order.totalAmount, 2750);
  assert.equal(result.order.currency, 'GBP');
  assert.equal(result.order.products[0].price, 2750);
  assert.equal(f.reads.some(({ table }) => table === 'products'), false);
  assert.equal(f.writes.length, 0);
});

test('server approval—not legacy dealer metrics or a client route—selects marketplace checkout', async () => {
  const dealerProduct = { ...baseProduct, dealer_id: 'dealer-1', currency: 'EUR' };
  const healthyDealer = {
    dealerId: 'dealer-1', sellerName: 'Prague Timepieces s.r.o.', configuredTier: 'standard',
    activeDays: 100, completedSales: 12, unresolvedDisputes: 0,
    directSalesEnabled: true, platformEscrowPaymentReady: true, sellerApproved: true, sellerVerified: true, paymentDetailsVerified: true, escrowEnabled: true,
    complianceStatus: 'clear', refundStatus: 'clear', sourceValueEur: 2500,
  };
  const f = fixture({
    product: dealerProduct,
    policyResolver: (_watch, options) => purchasePolicy.evaluatePurchasePolicy({
      ...healthyDealer,
      buyerRequestsProtection: options.buyerRequestsProtection,
    }),
  });
  const result = await f.createOrder({
    ...input,
    expectedCurrency: 'EUR',
    expectedPurchaseRoute: 'escrow',
    expectedSellerKey: 'dealer:dealer-1',
    purchaseRoute: 'kariv_direct',
    buyerRequestsProtection: false,
  });
  assert.equal(result.ok, true);
  const row = f.writes.find(({ table }) => table === 'orders').row;
  assert.equal(row.purchase_route, 'escrow');
  assert.equal(row.purchase_policy_snapshot.purchase_route, 'escrow');
  assert.equal(row.purchase_policy_snapshot.seller_name, 'Prague Timepieces s.r.o.');
  assert.equal(row.buyer_selected_protection, false);
  assert.equal(f.rpcCalls.length, 1);
  assert.equal(f.policyCalls[0].options.buyerRequestsProtection, false);
});

test('new orders cannot use legacy Kariv terms or buy an unassigned watch', async () => {
  for (const terms of [input, { ...input, expectedPurchaseRoute: 'kariv_direct', expectedSellerKey: 'kariv' }]) {
    const f = fixture({ product: { ...baseProduct, dealer_id: null } });
    assert.equal((await f.createOrder(terms)).ok, false);
    assert.equal(f.writes.length, 0);
  }
});

test('legacy assignments preserve the seller of record; conflicting assignments cannot reserve stock', async () => {
  const legacy = fixture({ product: { ...baseProduct, dealer_id: null, dealer_user_id: 'dealer-1' } });
  assert.equal((await legacy.createOrder(input)).ok, true);
  assert.equal(legacy.writes.find(({ table }) => table === 'orders').row.dealer_user_id, 'dealer-1');
  assert.equal(legacy.rpcCalls[0].args.p_dealer_user_id, 'dealer-1');

  const conflict = fixture({ product: { ...baseProduct, dealer_user_id: 'other-dealer' } });
  assert.equal((await conflict.createOrder(input)).ok, false);
  assert.equal(conflict.writes.length, 0);
});

test('approved dealers use one marketplace route, while an unapproved dealer cannot create an order', async () => {
  const dealerProduct = { ...baseProduct, dealer_id: 'dealer-1', currency: 'EUR' };
  const dealer = {
    dealerId: 'dealer-1', configuredTier: 'standard', activeDays: 100, completedSales: 12,
    directSalesEnabled: true, platformEscrowPaymentReady: true, sellerApproved: true, sellerVerified: true, paymentDetailsVerified: true, escrowEnabled: true,
    complianceStatus: 'clear', refundStatus: 'clear', sourceValueEur: 2500,
  };
  const approvedFixture = fixture({
    product: dealerProduct,
    policyResolver: (_watch, options) => purchasePolicy.evaluatePurchasePolicy({ ...dealer, buyerRequestsProtection: options.buyerRequestsProtection }),
  });
  const approvedResult = await approvedFixture.createOrder({ ...input, expectedCurrency: 'EUR', expectedPurchaseRoute: 'escrow', expectedSellerKey: 'dealer:dealer-1', buyerRequestsProtection: true });
  assert.equal(approvedResult.ok, true);
  const approvedRow = approvedFixture.writes.find(({ table }) => table === 'orders').row;
  assert.equal(approvedRow.purchase_route, 'escrow');
  assert.equal(approvedRow.buyer_selected_protection, false);
  assert.equal(approvedRow.purchase_policy_snapshot.buyer_selected_protection, false);
  assert.equal(approvedRow.purchase_policy_snapshot.reason_codes, undefined);

  const heldFixture = fixture({
    product: dealerProduct,
    policyResolver: () => purchasePolicy.evaluatePurchasePolicy({ ...dealer, sellerApproved: false }),
  });
  const heldResult = await heldFixture.createOrder({ ...input, expectedCurrency: 'EUR', expectedPurchaseRoute: 'escrow', expectedSellerKey: 'dealer:dealer-1' });
  assert.equal(heldResult.ok, false);
  assert.equal(heldResult.code, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(heldResult.policy, undefined);
  assert.equal(heldFixture.writes.length, 0);
});

test('a live route change requires the buyer to review terms again', async () => {
  const dealerProduct = { ...baseProduct, dealer_id: 'dealer-1', currency: 'EUR' };
  const f = fixture({
    product: dealerProduct,
    policyResolver: () => purchasePolicy.evaluatePurchasePolicy({
      dealerId: 'dealer-1',
      sellerApproved: true,
      sellerVerified: true,
      configuredTier: 'probationary',
      escrowEnabled: true,
      sourceValueEur: 2500,
    }),
  });
  const result = await f.createOrder({
    ...input,
    expectedCurrency: 'EUR',
    expectedPurchaseRoute: 'escrow',
    expectedSellerKey: 'dealer:dealer-1',
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.purchaseRoute, undefined);
  assert.equal(result.buyerMayChooseProtection, undefined);
  assert.equal(f.writes.length, 0);
});

test('a seller reassignment with the same route requires the buyer to review terms again', async () => {
  const dealerProduct = { ...baseProduct, dealer_id: 'dealer-2', currency: 'EUR' };
  const f = fixture({
    product: dealerProduct,
    policyResolver: () => purchasePolicy.evaluatePurchasePolicy({
      dealerId: 'dealer-2', configuredTier: 'standard', activeDays: 100, completedSales: 12,
      directSalesEnabled: true, platformEscrowPaymentReady: true, sellerApproved: true, sellerVerified: true, paymentDetailsVerified: true, escrowEnabled: true,
      complianceStatus: 'clear', refundStatus: 'clear', sourceValueEur: 2500,
    }),
  });
  const result = await f.createOrder({
    ...input,
    expectedCurrency: 'EUR',
    expectedPurchaseRoute: 'escrow',
    expectedSellerKey: 'dealer:dealer-1',
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'PURCHASE_ROUTE_CHANGED');
  assert.equal(f.writes.length, 0);
});

test('checkout uses current pricing; the order portal displays saved amounts without recalculation', () => {
  const checkout = readFileSync(new URL('../src/page-content/Checkout.jsx', import.meta.url), 'utf8');
  assert.match(checkout, /useStorefrontPricing\(\)/);
  assert.match(checkout, /getPricing\(product \|\| \{\}\)/);
  assert.match(checkout, /formatPrice\(pricing.price, pricing.currency\)/);
  assert.match(checkout, /if \(!availableToPurchase\) return false/);
  assert.match(checkout, /if \(!canSubmit\(\) \|\| submitting\) return/);
  assert.doesNotMatch(checkout, /salePrice \|\| product.price/);
  for (const file of ['PortalOrders', 'PortalOrderDetail']) {
    const portal = readFileSync(new URL(`../src/page-content/portal/${file}.jsx`, import.meta.url), 'utf8');
    assert.match(portal, /formatPrice\(order.totalAmount, order.currency \|\| 'EUR'\)/);
    assert.doesNotMatch(portal, /getProductPricing|salePrice/);
  }
});

test('order presentation preserves the checkout-time verified seller of record', () => {
  const identities = new Map([['dealer-1', { fullName: 'Changed account name' }]]);
  const shaped = orderShaping.mapOrderRow({
    id: 'order-1',
    buyer_user_id: 'buyer',
    dealer_user_id: 'dealer-1',
    products: [],
    purchase_route: 'dealer_direct',
    purchase_policy_snapshot: { seller_name: 'Prague Timepieces s.r.o.' },
  }, { identities });
  assert.equal(shaped.dealerName, 'Prague Timepieces s.r.o.');
});

test('a listing excluded from German publication cannot be reserved or purchased by ID', async () => {
  const state = fixture({ published: false });
  assert.equal((await state.createOrder(input)).ok, false);
  assert.equal(state.writes.length, 0);
});

test('a rejected delivery address or an unavailable payout cannot create an order', async () => {
  for (const [country, postalCode, code] of [['AT', '1010', 'UNSUPPORTED_SHIPPING_DESTINATION'], ['CZ', '11000', 'UNSUPPORTED_SHIPPING_DESTINATION'], ['US', '10001', 'UNSUPPORTED_SHIPPING_DESTINATION'], ['DE', '', 'INVALID_SHIPPING_ADDRESS'], ['DE', '1234', 'INVALID_SHIPPING_ADDRESS']]) {
    const f = fixture();
    const result = await f.createOrder({ ...input, shippingDetails: { ...input.shippingDetails, country, postalCode } });
    assert.equal(result.code, code);
    assert.equal(f.rpcCalls.length, 0);
    assert.equal(f.writes.length, 0);
  }
  const f = fixture({ reservationError: { code: 'K0001' } });
  assert.equal((await f.createOrder(input)).code, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(f.writes.length, 0);
});

test('the German order saves the server delivery dates and ignores client-provided estimates', async () => {
  const f = fixture();
  const result = await f.createOrder({ ...input, shippingDetails: { ...input.shippingDetails, country: 'Deutschland', postalCode: '01219', deliveryEstimate: { latestDeliveryDate: '1900-01-01' } } });
  const estimate = result.order.shippingDetails.deliveryEstimate;
  assert.equal(estimate.countryCode, 'DE');
  assert.match(estimate.earliestDeliveryDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(estimate.latestDeliveryDate >= estimate.earliestDeliveryDate);
});
