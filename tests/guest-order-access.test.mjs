import * as checkoutTerms from '../src/lib/checkoutTerms.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import * as shaping from '../src/lib/orderShaping.js';
import * as policy from '../src/lib/purchasePolicy.js';

function compile(path, modules) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const result = ts.transpileModule(source, {compilerOptions:{target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS}});
  const output = {exports:{}};
  compileFunction(result.outputText,['require','module','exports'])(key => modules[key],output,output.exports);
  return output.exports;
}

test('guest links authorize one order and only a validated private cookie can reopen it', async () => {
  const id='11111111-1111-4111-8111-111111111111';
  const other='22222222-2222-4222-8222-222222222222';
  const secret=crypto.randomBytes(32).toString('hex');
  const wrong=crypto.randomBytes(32).toString('hex');
  const jar=new Map();
  const buyer=compile('../src/lib/orderBuyer.js',{
    'node:crypto':crypto, 'node:net':net, 'server-only':{},
    'next/headers': {cookies:async()=>({get:n=>jar.get(n),set:(n,v,opts)=>jar.set(n,{value:v,...opts})})},
    './serverAuth.js':{getCurrentUser:async()=>null},
  });
  const storedBuyer=buyer.guestBuyerId(secret);
  assert.equal(buyer.guestBuyerId('invalid'),null);
  assert.match(storedBuyer,/^guest_[a-f0-9]{64}$/);
  assert.ok(!storedBuyer.includes(secret));
  const rows = [
    {id,store_id:'kariv',buyer_user_id:storedBuyer,dealer_user_id:'dealer',purchase_policy_version:4,purchase_route:'escrow',
      purchase_policy_snapshot:{seller_name:'Uhrenhaus'},escrow_status:'dealer_accepted',purchase_status:'awaiting_payment',products:[],total_amount:1000,currency:'EUR'},
    {id:other,store_id:'kariv',buyer_user_id:buyer.guestBuyerId(wrong),purchase_policy_version:4,purchase_route:'escrow'},
  ];
  const tables = {
    orders:rows, kariv_checkout_contacts:[{order_id:id,store_id:'kariv',email:'guest@example.test',billing_address:{fullName:'Buyer'}}],
    order_payment_instructions:[{order_id:id,store_id:'kariv',instructions:'Private Kariv transfer instructions'}], disputes:[],order_messages:[],
  };
  const client={
    from(table) {
      const filters=[];
      const filtered=()=> (tables[table] || []).filter(row=>filters.every(f=>f(row)));
      const q={select:()=>q,order:()=>q,limit:()=>q,eq(k,v){filters.push(row=>row[k]===v);return q;},
        in(k,vs){filters.push(row=>vs.includes(row[k]));return q;},
        maybeSingle:async()=>({data:filtered()[0],error:null}),then(cb){return Promise.resolve({data:filtered(),error:null}).then(cb);}};
      return q;
    },
    async rpc(name) {
      assert.equal(name,'kariv_escrow_order_payable');return {data:true,error:null};
    },
  };
  const a=compile('../src/actions/orders.js',{
    '@/lib/orderBuyer':buyer,'@/lib/supabaseAdmin':{supabaseAdmin:client},'@/lib/supabaseData':{STORE_ID:'kariv'},
    '@/lib/orderShaping':shaping,'@/lib/orderIdentities':{loadIdentities:async()=>new Map()},'@/lib/purchasePolicy':policy,
  });
  assert.equal(await a.getGuestReceipt(id),null);
  assert.equal(await a.restoreGuestOrderAccess(id,wrong),false);
  assert.equal(await a.restoreGuestOrderAccess(other,secret),false);
  assert.equal(await a.restoreGuestOrderAccess(id,'guest@example.test'),false);
  assert.equal(jar.size,0);
  assert.equal(await a.restoreGuestOrderAccess(id,secret),true);
  const cookie=[...jar.values()][0];
  assert.equal(cookie.httpOnly,true);assert.equal(cookie.sameSite,'lax');
  assert.equal((await buyer.getOrderBuyer(id)).id,storedBuyer);
  assert.equal(await a.getGuestReceipt(other),null);
  const receipt=await a.getGuestReceipt(id);
  assert.equal(receipt.order.sellerPaymentInstructions,'Private Kariv transfer instructions');
  assert.equal(receipt.order.customerEmail,'guest@example.test');
  assert.equal(receipt.order.orderReference,'KG-'+id.replace(/-/g,'').toUpperCase());
  assert.equal(receipt.order.dealerName,'Uhrenhaus');
  assert.equal((await a.cancelMyUnpaidOrder(id)).ok,false);
  // The order's stored owner digest is public to database operators, and cannot be replayed as the secret.
  jar.clear();
  assert.equal(await a.restoreGuestOrderAccess(id,storedBuyer.slice(6)),false);
  assert.equal(await a.getGuestReceipt(id),null);
});

test('anonymous invoice order reserves once with no transfer details, one confirmation email and a recoverable private link', async () => {
  const store = 'test-store';
  const alerts = [];
  const guestAccessKey = crypto.randomBytes(32).toString('hex');
  const owner = 'guest_' + crypto.createHash('sha256').update('kariv-order-access-v1:' + guestAccessKey).digest('hex');
  const address = { fullName:'Klara M.', street:'Markt 1', city:'Berlin', postalCode:'10115', country:'DE' };
  const product = { id:'listing',store_id:store,dealer_id:'dealer',status:'active',stock_quantity:1,price:1000,currency:'EUR',updated_at:'2026-12-29T10:00:00Z' };
  const input = {productId:product.id, guestAccessKey, email:'guest@example.test', shippingDetails:address, billingDetails:address,
    idempotencyKey:'retry-id', expectedPrice:1000,expectedCurrency:'EUR',expectedPurchaseRoute:'invoice_order',expectedSellerKey:'dealer:dealer',expectedSellerName:'Uhrenhaus'};
  const sent = [];
  const cookies = [];
  const tables = { products:[product],orders:[],kariv_checkout_contacts:[],order_payment_instructions:[],order_messages:[] };
  const db = {
    from(table) {
      assert.ok(Object.hasOwn(tables, table), 'Guest checkout must not write a Clerk/customer profile');
      const filters = [];
      let change;
      const read = () => {
        const matched = tables[table].filter(row => filters.every(([k,v]) => Array.isArray(v) ? v.includes(row[k]) : row[k]===v));
        if (change) matched.forEach(row => Object.assign(row,change));
        return matched;
      };
      const query = {
        gte:()=>query, select:()=>query, eq(k,v){filters.push([k,v]);return query;}, in(k,v){filters.push([k,v]);return query;},
        is(k,v){return query.eq(k,v);}, order:()=>query, limit:()=>query, update(row){change=row;return query;},
        async maybeSingle(){return {data:read()[0],error:null};}, async single(){return query.maybeSingle();},
        then(resolve){const data=read();return Promise.resolve({data,error:null,count:data.length}).then(resolve);},
      };
      return query;
    },
    async rpc(name, args) {
      assert.equal(name,'reserve_kariv_invoice_order');
      assert.equal(args.p_buyer_user_id,owner);
      assert.equal(args.p_product_updated_at,product.updated_at);
      assert.equal(args.p_policy.purchase_route,'invoice_order');
      assert.equal(product.stock_quantity,1);
      const id='11111111-1111-4111-8111-111111111111';
      tables.orders.push({id,store_id:args.p_store_id,buyer_user_id:args.p_buyer_user_id,dealer_user_id:args.p_dealer_user_id,
        idempotency_key:args.p_idempotency_key,products:[args.p_line_item],total_amount:args.p_source_value_eur,
        currency:'EUR',shipping_address:args.p_shipping_address,payment_method:'bank_transfer',payment_reference:null,
        escrow_status:'pending_review',purchase_route:'manual_review',purchase_status:'awaiting_seller_confirmation',
        purchase_policy_version:args.p_policy.version,inventory_reserved:true,reservation_expires_at:null,
        purchase_policy_snapshot:{...args.p_policy,origin:'invoice_order',purchase_route:'manual_review',payment_due:false}});
      tables.kariv_checkout_contacts.push({order_id:id,store_id:args.p_store_id,email:args.p_email,
        billing_address:args.p_billing_address,confirmation_claimed_at:null});
      product.stock_quantity--;
      return {data:id,error:null};
    },
  };
  const actions = compile('../src/actions/orders.js',{
    '@/lib/serverAuth':{getCurrentUser:async()=>null},
    '@/lib/orderBuyer':{guestBuyerId:k=>k===guestAccessKey?owner:null,guestNetworkKey:async()=>null,setGuestAccess:async(...args)=>cookies.push(args)},
    '@/lib/guestOrderEmail':{sendRequestAlert: async (...args)=>alerts.push(args),sendGuestOrderEmail:async(...args)=>{sent.push(args);return true;}},
    '@/lib/supabaseAdmin':{supabaseAdmin:db},'@/lib/supabaseData':{STORE_ID:store},
    '@/lib/orderShaping':shaping,'@/lib/orderIdentities':{loadIdentities:async()=>new Map()},
    './publicProducts.js':{readPublicProducts:async()=>[{dealerId:'dealer',productTitle_de:'Testuhr'}]},
    '@/lib/purchasePolicy':policy,'@/lib/catalogTranslations':{loadCatalogTranslations:async()=>({})},
    '@/lib/productMerchant':{getProductPricing:()=>({price:1000,currency:'EUR'})},
    '@/lib/currencyConversion':{matchesCheckoutPrice:(p,a,c)=>p.price===a && p.currency===c},
    '@/lib/checkoutTerms': checkoutTerms,
    '@/lib/shipping':{getShippingAddressError:()=>null,getShippingEstimate:()=>({countryCode:'DE'})},
    '@/lib/purchasePolicyServer':{getProductPurchasePolicy:async()=>({sellerApproved:true,purchaseRoute:'invoice_order',dealerId:'dealer',sellerName:'Uhrenhaus',policyVersion:4,reasonCodes:['invoice_before_dispatch']})},
  });
  const result = await actions.createOrder(input);
  assert.equal(result.ok,true);
  const id = result.order.id;
  assert.deepEqual(alerts,[[id,true]]);
  assert.equal(tables.orders[0].buyer_user_id,owner);
  assert.equal(tables.kariv_checkout_contacts[0].email,input.email);
  assert.equal(tables.kariv_checkout_contacts[0].billing_address.fullName,address.fullName);
  assert.ok(!JSON.stringify(tables).includes(guestAccessKey));
  const path='/guest-order/'+id+'#'+guestAccessKey;
  assert.equal(result.guestOrderPath,path);
  assert.equal(result.confirmationEmailSent,true);
  assert.equal(result.order.sellerPaymentInstructions,'');
  assert.equal(result.order.availabilityRequest,false);
  assert.equal(result.order.invoiceOrder,true);
  assert.equal(result.order.purchaseStatus,'awaiting_seller_confirmation');
  assert.equal(result.order.inventoryReserved,true);
  assert.equal(product.stock_quantity,0);
  assert.equal(tables.order_payment_instructions.length,0);
  assert.deepEqual(cookies[0],[id,guestAccessKey]);
  assert.deepEqual(sent,[[input.email,path,result.order.orderReference,false,result.order]]);
  const replay=await actions.createOrder({...input,email:'redirect@example.test'});
  assert.equal(replay.guestOrderPath,path);
  assert.equal(tables.orders.length,1);
  assert.equal(tables.kariv_checkout_contacts[0].email,input.email);
  assert.equal(alerts.length,1);
  assert.equal(sent.length,1);
});
