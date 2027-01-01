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
  id: 'watch', store_id: 'kariv', updated_at: '2026-12-27T10:00:00Z', dealer_id: 'dealer-1', status: 'active', stock_quantity: 1,
  name: 'Watch', price: 3000, sale_price: 2500, currency: 'EUR', brands: { name: 'Example' },
};

function invoicePolicy(options) {
  const base = purchasePolicy.evaluatePurchasePolicy(options);
  return base.sellerApproved ? {
    ...base, purchaseRoute: 'invoice_order', escrowRequired: false, reasonCodes: ['invoice_before_dispatch'],
  } : base;
}

function fixture({ product = baseProduct, existing = null, signedIn = true, emailVerified = true, policyResolver = null,
  published = true, reserveErrors = [], contactCount = 0 } = {}) {
  product = { ...product };
  const writes = [], reads = [], rpcCalls = [], policyCalls = [], alerts = [], confirmations = [];
  const orders = existing ? [{ ...existing }] : [];
  const contacts = [];
  let authCalls = 0;
  const database = {
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      assert.equal(name, 'reserve_kariv_invoice_order');
      if (reserveErrors.length) return { data:null, error:{ code:reserveErrors.shift(), message:'internal SQL failure' } };
      const row = {
        id: 'order-' + (orders.length + 1), store_id:args.p_store_id, dealer_user_id:args.p_dealer_user_id,
        buyer_user_id:args.p_buyer_user_id, idempotency_key:args.p_idempotency_key, products:[args.p_line_item],
        total_amount:args.p_source_value_eur, currency:'EUR', payment_method:'bank_transfer',
        escrow_status:'pending_review', purchase_route:'manual_review', purchase_status:'awaiting_seller_confirmation',
        purchase_policy_version:args.p_policy.version, buyer_selected_protection:false,
        purchase_policy_snapshot:{...args.p_policy, origin:'invoice_order', purchase_route:'manual_review', payment_due:false},
        shipping_address:args.p_shipping_address, inventory_reserved:true, reservation_expires_at:null,
      };
      orders.push(row);
      product.stock_quantity--;
      contacts.push({ order_id:row.id, store_id:row.store_id, email:args.p_email,
        billing_address:args.p_billing_address, confirmation_claimed_at:null });
      return { data:row.id, error:null };
    },
    from(table) {
      const filters = [];
      let pendingUpdate, head = false;
      const query = {
        select(_columns, options) { head = options?.head === true; return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        is(key, value) { return query.eq(key, value); },
        in() { return query; },
        gte() { return query; },
        order() { return query; },
        limit() { return query; },
        update(patch) { pendingUpdate = patch; return query; },
        async maybeSingle() {
          reads.push({ table, filters: [...filters] });
          const rows = table === 'products' ? [product] : table === 'orders' ? orders
            : table === 'kariv_checkout_contacts' ? contacts : [];
          const row = rows.find(item => filters.every(([key, value]) => item[key] === value));
          if (row && pendingUpdate) {
            Object.assign(row, pendingUpdate);
            writes.push({ table, row: { ...row } });
          }
          return { data: row ? { ...row } : null, error: null };
        },
        async upsert(row) {
          assert.equal(table, 'customers');
          writes.push({ table, row });
          return { error: null };
        },
        then(resolve, reject) {
          if (head) return Promise.resolve({ count: table === 'orders' ? orders.length : contactCount, error: null }).then(resolve, reject);
          if (!['order_messages','kariv_checkout_contacts','order_payment_instructions'].includes(table)) throw new Error(`Unexpected fixture query ${table}`);
          return Promise.resolve({ data: table === 'kariv_checkout_contacts' ? contacts : [], error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  const imports = {
    '@/lib/checkoutTerms': checkoutTerms,
    '@/lib/shipping': shipping,
    '@/lib/orderBuyer': { guestBuyerId: () => null },
    '@/lib/guestOrderEmail': {
      sendRequestAlert: async id => { alerts.push(id); return true; },
      sendGuestOrderEmail: async (...args) => { confirmations.push(args); return true; },
    },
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
          : invoicePolicy({
            dealerId: resolveListingDealerId(watch),
            sellerName: 'Example Dealer', sellerApproved: Boolean(resolveListingDealerId(watch)),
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
  return { createOrder: module.exports.createOrder, reads, writes, rpcCalls, policyCalls, orders, contacts, alerts, confirmations, authCalls: () => authCalls };
}

const input = { productId: 'watch', shippingDetails: { fullName: 'Test buyer', street: 'Example 1', city: 'Berlin', postalCode: '10115', country: 'DE' }, email: 'buyer@example.test', billingDetails: { fullName: 'Test buyer', street: 'Example 1', city: 'Zurich', postalCode: '8001', country: 'CH' }, idempotencyKey: 'test-key', locale: 'de', expectedPrice: 2500, expectedCurrency: 'EUR', expectedPurchaseRoute: 'invoice_order', expectedSellerKey: 'dealer:dealer-1', expectedSellerName:'Example Dealer' };

test('real order action snapshots the shared validated current price and recorded currency', async () => {
  for (const [sale_price, expected] of [[2500, 2500], [null, 3000], [0, 3000], [-20, 3000], [4000, 3000], [3000, 3000]]) {
    const f = fixture({ product: { ...baseProduct, sale_price } });
    const result = await f.createOrder({ ...input, expectedPrice: expected, total: 1, price: 1, currency: 'USD' });
    assert.equal(result.ok, true);
    const row = f.orders[0];
    assert.equal(row.total_amount, expected);
    assert.equal(row.products[0].price, expected);
    assert.equal(row.currency, 'EUR');
    assert.equal(row.products[0].currency, 'EUR');
    assert.equal(row.buyer_user_id, 'buyer');
    assert.equal(row.store_id, 'kariv');
    assert.equal(row.payment_method, 'bank_transfer');
    assert.equal(row.escrow_status, 'pending_review');
    assert.equal(row.purchase_route, 'manual_review');
    assert.equal(row.purchase_status, 'awaiting_seller_confirmation');
    assert.equal(row.purchase_policy_snapshot.origin, 'invoice_order');
    assert.equal(row.purchase_policy_snapshot.payment_due, false);
    assert.equal(result.order.availabilityRequest, false);
    assert.equal(result.order.invoiceOrder, true);
    assert.equal(result.order.invoiceIssued, false);
    assert.equal(result.order.isProtected, false);
    assert.equal(result.order.sellerPaymentInstructions, '');
    assert.equal(row.purchase_policy_version, purchasePolicy.PURCHASE_POLICY_VERSION);
    assert.equal(row.purchase_policy_snapshot.purchase_route, 'manual_review');
    assert.equal(row.products[0].vat_rate, 19);
    assert.equal(Math.round(row.products[0].net_amount * 100) + Math.round(row.products[0].vat_amount * 100), expected * 100);
    assert.equal(row.shipping_address.country, 'DE');
    assert.equal(row.shipping_address.deliveryEstimate.countryCode, 'DE');
    assert.equal(row.inventory_reserved, true);
    assert.equal(row.reservation_expires_at, null);
    assert.equal(f.writes.some(({ table }) => table === 'products' || table === 'order_payment_instructions'), false);
    assert.equal(f.rpcCalls.length, 1);
    const {args} = f.rpcCalls[0];
    assert.equal(args.p_store_id, 'kariv');
    assert.equal(args.p_product_id, 'watch');
    assert.equal(args.p_product_updated_at, baseProduct.updated_at);
    assert.equal(args.p_buyer_user_id, 'buyer');
    assert.equal(args.p_source_value_eur, expected);
    assert.equal(args.p_policy.purchase_route, 'invoice_order');
    assert.equal(args.p_policy.seller_name, input.expectedSellerName);
    assert.equal(args.p_billing_address.country, 'CH');
    assert.equal(args.p_guest_network, null);
    assert.deepEqual(f.alerts, [row.id]);
    assert.deepEqual(f.confirmations, [[input.email, '/portal/orders/' + row.id, result.order.orderReference, false, result.order]]);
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

test('same-key retry preserves the committed order while a second attempt cannot reserve the sold-out watch', async () => {
  const f = fixture();
  const first = await f.createOrder(input);
  assert.equal(first.ok, true);
  const retry = await f.createOrder(input);
  assert.equal(retry.order.id, first.order.id);
  assert.equal((await f.createOrder({...input, idempotencyKey:'different-attempt'})).ok, false);
  for (const override of [{productId:'other'}, {expectedPurchaseRoute:'availability_request'}, {expectedSellerKey:'dealer:other'},
    {expectedSellerName:undefined}, {expectedSellerName:'Renamed GmbH'}]) {
    assert.equal((await f.createOrder({...input,...override})).ok,false);
  }
  assert.equal(f.orders.length, 1);
  assert.equal(f.rpcCalls.length, 1);
  assert.equal(f.alerts.length, 1);
  assert.equal(f.confirmations.length, 1);
});

test('a failed reservation never creates a partial order or exposes a database message, and can be retried', async () => {
  for (const code of ['K0001','K0002','K0003','offline']) {
    const f = fixture({ reserveErrors:[code] });
    const failure = await f.createOrder(input);
    assert.equal(failure.ok,false);
    assert.doesNotMatch(failure.error,/internal SQL/);
    if (['K0001','K0002'].includes(code)) assert.equal(failure.code,'PURCHASE_ROUTE_CHANGED');
    if (code==='K0003') assert.match(failure.error,/Bestelllimit/);
    assert.deepEqual([f.orders.length,f.contacts.length,f.writes.length,f.alerts.length,f.confirmations.length],[0,0,0,0,0]);
    const result = await f.createOrder(input);
    assert.equal(result.ok,true);
    assert.equal(f.orders.length,1);
    assert.equal(f.contacts[0].email,input.email);
    assert.equal(f.confirmations.length,1);
    assert.equal(f.alerts.length,1);
  }
});

test('signed-in buyer checkout keeps the supplied contact without requiring an extra account verification', async () => {
  const f = fixture({ emailVerified:false });
  const result = await f.createOrder(input);
  assert.equal(result.ok,true);
  assert.equal(f.rpcCalls[0].args.p_email,input.email);
  assert.equal(f.orders[0].inventory_reserved,true);
});

test('a previous invoice order replays at its original amount without repricing or another reservation', async () => {
  const existing = {
    id:'existing-order', store_id:'kariv', buyer_user_id:'buyer', dealer_user_id:'dealer-1', idempotency_key:'test-key',
    purchase_route:'manual_review', purchase_policy_version:4, purchase_status:'awaiting_seller_confirmation',
    purchase_policy_snapshot:{ origin:'invoice_order', seller_name:input.expectedSellerName },
    total_amount:2750, currency:'EUR', products:[{product_id:'watch', title:'Original watch', price:2750, currency:'EUR', quantity:1}],
  };
  const f = fixture({ existing, product:{...baseProduct,price:9000} });
  const result = await f.createOrder({...input,expectedPrice:2750});
  assert.equal(result.order.totalAmount,2750);
  assert.equal(result.order.products[0].price,2750);
  assert.equal(f.reads.some(({table})=>table==='products'),false);
  assert.equal(f.rpcCalls.length,0);
  assert.equal(f.writes.length,0);
});

test('seller name is mandatory and must match exactly, even if the dealer ID is unchanged', async () => {
  for (const expectedSellerName of [undefined,'','Other Seller']) {
    const f = fixture();
    const result = await f.createOrder({...input,expectedSellerName});
    assert.equal(result.ok,false);
    assert.equal(result.code,'PURCHASE_ROUTE_CHANGED');
    assert.equal(f.rpcCalls.length,0);
    assert.equal(f.writes.length,0);
  }
});

test('server approval selects the invoice route despite forged client payment settings', async () => {
  const dealerProduct = { ...baseProduct, dealer_id: 'dealer-1', currency: 'EUR' };
  const healthyDealer = {
    dealerId: 'dealer-1', sellerName: 'Prague Timepieces s.r.o.', configuredTier: 'standard',
    activeDays: 100, completedSales: 12, unresolvedDisputes: 0,
    directSalesEnabled: true, platformEscrowPaymentReady: true, sellerApproved: true, sellerVerified: true, paymentDetailsVerified: true, escrowEnabled: true,
    complianceStatus: 'clear', refundStatus: 'clear', sourceValueEur: 2500,
  };
  const f = fixture({
    product: dealerProduct,
    policyResolver: (_watch, options) => invoicePolicy({
      ...healthyDealer,
      buyerRequestsProtection: options.buyerRequestsProtection,
    }),
  });
  const result = await f.createOrder({
    ...input,
    expectedCurrency: 'EUR',
    expectedPurchaseRoute: 'invoice_order',
    expectedSellerKey: 'dealer:dealer-1',
    expectedSellerName: healthyDealer.sellerName,
    purchaseRoute: 'kariv_direct',
    buyerRequestsProtection: false,
  });
  assert.equal(result.ok, true);
  const row = f.orders[0];
  assert.equal(row.purchase_route, 'manual_review');
  assert.equal(row.purchase_policy_snapshot.purchase_route, 'manual_review');
  assert.equal(row.purchase_policy_snapshot.seller_name, 'Prague Timepieces s.r.o.');
  assert.equal(row.buyer_selected_protection, false);
  assert.equal(f.rpcCalls[0].args.p_policy.purchase_route, 'invoice_order');
  assert.equal(f.policyCalls[0].options.buyerRequestsProtection, false);
});

test('new orders cannot use legacy Kariv terms or buy an unassigned watch', async () => {
  const oldCheckout = fixture();
  for (const expectedPurchaseRoute of ['availability_request','escrow','manual_review',undefined]) {
    assert.equal((await oldCheckout.createOrder({ ...input, expectedPurchaseRoute })).ok, false);
  }
  assert.equal(oldCheckout.rpcCalls.length,0);
  assert.equal(oldCheckout.writes.length, 0);
  for (const terms of [input, { ...input, expectedPurchaseRoute: 'kariv_direct', expectedSellerKey: 'kariv' }]) {
    const f = fixture({ product: { ...baseProduct, dealer_id: null } });
    assert.equal((await f.createOrder(terms)).ok, false);
    assert.equal(f.writes.length, 0);
  }
});

test('legacy assignments preserve the seller of record; conflicting assignments block orders', async () => {
  const legacy = fixture({ product: { ...baseProduct, dealer_id: null, dealer_user_id: 'dealer-1' } });
  assert.equal((await legacy.createOrder(input)).ok, true);
  assert.equal(legacy.orders[0].dealer_user_id, 'dealer-1');
  assert.equal(legacy.rpcCalls[0].args.p_dealer_user_id, 'dealer-1');

  const conflict = fixture({ product: { ...baseProduct, dealer_user_id: 'other-dealer' } });
  assert.equal((await conflict.createOrder(input)).ok, false);
  assert.equal(conflict.writes.length, 0);
});

test('approved dealers use one marketplace route, while an unapproved dealer cannot create an order', async () => {
  const dealerProduct = { ...baseProduct, dealer_id: 'dealer-1', currency: 'EUR' };
  const dealer = {
    dealerId: 'dealer-1', sellerName: input.expectedSellerName, configuredTier: 'standard', activeDays: 100, completedSales: 12,
    directSalesEnabled: true, platformEscrowPaymentReady: true, sellerApproved: true, sellerVerified: true, paymentDetailsVerified: true, escrowEnabled: true,
    complianceStatus: 'clear', refundStatus: 'clear', sourceValueEur: 2500,
  };
  const approvedFixture = fixture({
    product: dealerProduct,
    policyResolver: (_watch, options) => invoicePolicy({ ...dealer, buyerRequestsProtection: options.buyerRequestsProtection }),
  });
  const approvedResult = await approvedFixture.createOrder({ ...input, expectedCurrency: 'EUR', expectedPurchaseRoute: 'invoice_order', expectedSellerKey: 'dealer:dealer-1', buyerRequestsProtection: true });
  assert.equal(approvedResult.ok, true);
  const approvedRow = approvedFixture.orders[0];
  assert.equal(approvedRow.purchase_route, 'manual_review');
  assert.equal(approvedRow.buyer_selected_protection, false);
  assert.equal(approvedRow.purchase_policy_snapshot.buyer_selected_protection, false);
  assert.equal(approvedRow.purchase_policy_snapshot.reason_codes, undefined);

  const heldFixture = fixture({
    product: dealerProduct,
    policyResolver: () => purchasePolicy.evaluatePurchasePolicy({ ...dealer, sellerApproved: false }),
  });
  const heldResult = await heldFixture.createOrder({ ...input, expectedCurrency: 'EUR', expectedPurchaseRoute: 'invoice_order', expectedSellerKey: 'dealer:dealer-1' });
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
    expectedPurchaseRoute: 'invoice_order',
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
    policyResolver: () => invoicePolicy({
      dealerId: 'dealer-2', sellerName: input.expectedSellerName, configuredTier: 'standard', activeDays: 100, completedSales: 12,
      directSalesEnabled: true, platformEscrowPaymentReady: true, sellerApproved: true, sellerVerified: true, paymentDetailsVerified: true, escrowEnabled: true,
      complianceStatus: 'clear', refundStatus: 'clear', sourceValueEur: 2500,
    }),
  });
  const result = await f.createOrder({
    ...input,
    expectedCurrency: 'EUR',
    expectedPurchaseRoute: 'invoice_order',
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
    assert.match(portal, /formatPrice\(order.totalAmount, order.currency \|\| 'EUR', locale\)/);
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

test('a rejected delivery address or a rate limit prevents an order', async () => {
  for (const [country, postalCode, code] of [['AT', '1010', 'UNSUPPORTED_SHIPPING_DESTINATION'], ['CZ', '11000', 'UNSUPPORTED_SHIPPING_DESTINATION'], ['US', '10001', 'UNSUPPORTED_SHIPPING_DESTINATION'], ['DE', '', 'INVALID_SHIPPING_ADDRESS'], ['DE', '1234', 'INVALID_SHIPPING_ADDRESS']]) {
    const f = fixture();
    const result = await f.createOrder({ ...input, shippingDetails: { ...input.shippingDetails, country, postalCode } });
    assert.equal(result.code, code);
    assert.equal(f.rpcCalls.length, 0);
    assert.equal(f.writes.length, 0);
  }
  const f = fixture({ contactCount: 3 });
  assert.match((await f.createOrder(input)).error, /Bestelllimit/);
  assert.equal(f.writes.length, 0);
});

test('the server recalculates the German delivery estimate and ignores client-supplied dates', async () => {
  const f = fixture();
  const result = await f.createOrder({ ...input, shippingDetails: { ...input.shippingDetails, country: 'Deutschland', postalCode: '01219', deliveryEstimate: { latestDeliveryDate: '1900-01-01' } } });
  assert.equal(result.ok, true);
  assert.equal(result.order.shippingDetails.country, 'DE');
  assert.equal(result.order.shippingDetails.postalCode, '01219');
  assert.equal(result.order.shippingDetails.deliveryEstimate.countryCode, 'DE');
  assert.notEqual(result.order.shippingDetails.deliveryEstimate.latestDeliveryDate, '1900-01-01');
});
