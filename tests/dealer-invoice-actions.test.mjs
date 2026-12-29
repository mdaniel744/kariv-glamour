import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { mapOrderRow } from '../src/lib/orderShaping.js';

const source = readFileSync(new URL('../src/actions/dealerInvoices.js', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}});
const fields = {number: 'R/2026-21', address: 'Teststraße 1, Berlin', tax_id: 'DE-TEST', delivery: 'Januar 2027', mandate: 'agreement-2', authorized: true};

function fixture({admin=true, enabled=true, confirmed=true, reserved=false, ready=true, price=119, held=false, email=true} = {}) {
  const order = {invoiceOrder:reserved,inventoryReserved:reserved,availabilityRequest:!reserved, availabilityConfirmed:confirmed, escrowStatus:'pending_review',
    purchaseStatus:'awaiting_seller_confirmation', products:[{productId:'watch'}], billingDetails:{fullName:'Buyer'},
    customerEmail:'buyer@example.test', currency:'EUR', shippingDetails:{country:'DE'}, totalAmount:119, dealerId:'d1', dealerName:'Test GmbH'};
  const writes = [];
  const mail = [];
  const db = {
    from(table) {
      assert.equal(table,'products');
      const filters = [];
      const query = {select:()=>query,eq(k,v){filters.push([k,v]);return query;},async maybeSingle(){
        assert.deepEqual(filters,[['store_id','kariv'],['id','watch']]);
        return {data: {status:'active', stock_quantity:reserved?0:1, updated_at:'2026-12-20'}};
      }};
      return query;
    },
    rpc(name, params) {
      if (name === 'kariv_escrow_checkout_ready_dealers') return {eq(k,v){
        assert.equal(k,'dealer_user_id');assert.equal(v,'d1');
        return {maybeSingle: async()=>({data:ready ? {policy_revision:1} : null})};
      }};
      assert.equal(name,'issue_kariv_dealer_invoice');
      writes.push(params);
      Object.assign(order,{invoiceIssued:true,invoiceNumber:fields.number,sellerPaymentInstructions:'Private instructions',availabilityRequest:false});
      return {data:true};
    },
  };
  const modules = {
    '@/lib/serverAuth':{async requireAdmin(){if(!admin) throw new Error('denied');return {id:'staff'};}},
    '@/lib/supabaseAdmin':{supabaseAdmin:db}, '@/lib/supabaseData':{STORE_ID:'kariv'},
    '@/lib/purchasePolicyServer':{getProductPurchasePolicy:async()=>({purchaseRoute:'invoice_order',dealerId:'d1',sellerName:'Test GmbH',sourceValueEur:price})},
    './publicProducts.js':{readPublicProducts:async()=>held ? [] : [{dealerId:'d1'}]},
    './orders.js':{getAdminOrder:async()=>order},
    '@/lib/guestOrderEmail':{sendInvoiceNotice:async value=>{mail.push(value.customerEmail);return email;}},
  };
  const output = {};
  compileFunction(outputText,['require','exports','process'])(name=>modules[name],output,
    {env:{KARIV_INVOICE_COLLECTION_APPROVED:enabled?'true':undefined}});
  return {...output, writes, mail};
}

test('invoice actions require staff even while disabled, and fail closed before any money action', async()=>{
  const forbidden=fixture({admin:false,enabled:false});
  await assert.rejects(forbidden.getInvoiceReadiness('id'),/denied/);
  await assert.rejects(forbidden.issueDealerInvoice('id',fields),/denied/);
  for (const options of [{enabled:false},{confirmed:false},{ready:false},{price:120},{held:true}]) {
    const f=fixture(options);
    assert.equal((await f.getInvoiceReadiness('id')).ok,false);
    assert.equal((await f.issueDealerInvoice('id',fields)).ok,false);
    assert.deepEqual([f.writes,f.mail],[[],[]]);
  }
});

test('invoice requires explicit authority and can only use the server seller, price and bank destination', async()=>{
  const f=fixture();
  for (const change of [{authorized:false},{number:'bad\nformat'},{mandate:''},{delivery:'IBAN DE00'}]) {
    assert.equal((await f.issueDealerInvoice('id',{...fields,...change})).ok,false);
  }
  assert.deepEqual(f.writes,[]);
  assert.deepEqual(await f.getInvoiceReadiness('id'),{ok:true});
  const result=await f.issueDealerInvoice('id',{...fields,seller:'Wrong seller',amount:1,iban:'forged'});
  assert.ok(result.ok && result.emailed);
  assert.deepEqual(f.writes,[{p_store_id:'kariv',p_order_id:'id',p_admin_id:'staff',
    p_product_updated_at:'2026-12-20',p_invoice:{...fields,seller:'Test GmbH'}}]);
  assert.equal((await f.issueDealerInvoice('id',fields)).ok,false);
  assert.deepEqual(f.mail,['buyer@example.test']);
});

test('failed notification cannot issue a second invoice, private mandate stays with staff', async()=>{
  const f=fixture({email:false});
  const result=await f.issueDealerInvoice('id',fields);
  assert.ok(result.ok && !result.emailed);
  assert.equal((await f.issueDealerInvoice('id',fields)).ok,false);
  assert.equal(f.writes.length,1);
  const snapshot={origin:'availability_request',confirmed_at:'2026-12-20',confirmation_reference:'private-note',
    invoice:{...fields,issued_at:'2026-12-21',issued_by:'staff'}};
  const row={id:'id',purchase_route:'escrow',purchase_policy_version:4,purchase_policy_snapshot:snapshot};
  const publicView=mapOrderRow(row);
  assert.ok(publicView.invoiceIssued && !publicView.availabilityRequest);
  assert.equal(publicView.invoiceDetails.number,fields.number);
  assert.doesNotMatch(JSON.stringify(publicView),/private-note|agreement-2|staff/);
  assert.equal(mapOrderRow(row,{includePolicyAudit:true}).confirmationReference,'private-note');
});

test('a binding order can be invoiced against reserved stock once, only after payment authorization', async () => {
  const f = fixture({reserved:true, confirmed:false});
  assert.ok((await f.issueDealerInvoice('id',fields)).ok);
  assert.equal((await f.issueDealerInvoice('id',fields)).ok,false);
  assert.equal(f.writes.length,1);
  for (const flags of [{enabled:false},{ready:false},{price:118}]) {
    const blocked = fixture({reserved:true, ...flags});
    assert.equal((await blocked.issueDealerInvoice('id',fields)).ok,false);
    assert.equal(blocked.writes.length,0);
  }
});
