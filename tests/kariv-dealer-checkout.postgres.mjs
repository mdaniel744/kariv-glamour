// Runs against a disposable in-memory PostgreSQL database. Supply a local
// @electric-sql/pglite entrypoint via KARIV_TEST_PGLITE_MODULE when needed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const { PGlite } = await import(process.env.KARIV_TEST_PGLITE_MODULE || '@electric-sql/pglite');
const migration = name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
const store = '7efd71bc-0287-4f40-8a2f-1de330c49522';
const watch = '11111111-1111-4111-8111-111111111111';

async function existingDatabase(t) {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage; create schema kariv_publication_private;
    create table public.stores(id uuid primary key, owner_user_id text);
    create table public.dealer_applications(store_id uuid, dealer_user_id text, status text, company_name text, created_at timestamptz, reviewed_at timestamptz);
    create table public.dealer_commerce_profiles(store_id uuid, dealer_user_id text, policy_revision bigint, compliance_status text,
      refund_status text, payment_details_verified_at timestamptz, payment_beneficiary_name text, payment_iban text, payment_bic text, payment_bank_name text);
    alter table public.dealer_commerce_profiles add column seller_verified bool default true, add column direct_sales_enabled bool default true,
      add column tier text default 'probationary', add column activated_at timestamptz, add column reactivated_at timestamptz,
      add column underwritten bool default false, add column direct_limit_eur numeric;
    create table public.disputes(order_id uuid, status text);
    create table public.products(id uuid primary key, store_id uuid, dealer_id text, dealer_user_id text, stock_quantity int, status text,
      price numeric, sale_price numeric, currency text, updated_at timestamptz);
    create table public.orders(id uuid primary key default gen_random_uuid(), store_id uuid, buyer_user_id text, dealer_user_id text,
      products jsonb, total_amount numeric, currency text, payment_method text, escrow_status text, purchase_route text, purchase_status text,
      buyer_selected_protection bool, purchase_policy_version smallint, purchase_policy_snapshot jsonb, shipping_status text, shipping_address jsonb,
      idempotency_key text, inventory_reserved bool, reservation_expires_at timestamptz, payment_reference text,
      payment_review_deadline timestamptz, updated_at timestamptz, unique(store_id,buyer_user_id,idempotency_key));
    create table public.order_purchase_policy_audits(order_id uuid primary key references public.orders, store_id uuid, product_id uuid,
      dealer_user_id text, source_value_eur numeric, dealer_policy_revision bigint);
    create table public.order_payment_instructions(order_id uuid primary key, store_id uuid, dealer_user_id text, instructions text);
    create table public.order_payment_proof_events(store_id uuid, order_id uuid, proof_key text, event_type text, recorded_by text);
    create table public.order_messages(order_id uuid, sender text, sender_user_id text, recipient_role text, subject text, message text, kind text, is_read bool);
    create table storage.objects(bucket_id text,name text);
    grant select, insert, update, delete on all tables in schema public to service_role;
    insert into public.stores values ('${store}', 'owner');
    insert into public.dealer_applications values ('${store}', 'dealer', 'approved', 'Dealer GmbH', now());
    insert into public.dealer_commerce_profiles values ('${store}', 'dealer', 3, 'clear','clear',now(),'Dealer GmbH','DE89370400440532013000',null,'Testbank');
    insert into public.products values ('${watch}', '${store}', null, 'dealer', 1, 'active', 2300, 2200, 'EUR','2026-01-01');
  `);
  const draftRules = await migration('20261204090000_protect_kariv_drafts.sql');
  await db.exec(draftRules.match(/create function kariv_publication_private\.verified_dealers\(\)[\s\S]+?\$verified\$;/i)[0]);
  const oldRouting = await migration('20260921090000_create_purchase_routing.sql');
  for (const fn of ['guard_kariv_reserved_product_mutation', 'kariv_dealer_direct_eligible', 'cancel_kariv_order_before_payment']) {
    const definition = oldRouting.split('create or replace function public.' + fn + '(')[1].split('\n$$;')[0];
    await db.exec('create or replace function public.' + fn + '(' + definition + '\n$$;');
  }
  await db.exec('create trigger products_kariv_reservation_guard before update or delete on public.products for each row execute function public.guard_kariv_reserved_product_mutation();');
  await db.exec(await migration('20260922130000_approved_dealer_checkout.sql'));
  await db.exec(await migration('20261206090000_kariv_dealer_checkout.sql'));
  return db;
}

test('reserve, accept, reveal bank instructions, submit proof and confirm a dealer purchase', async t => {
  const db = await existingDatabase(t);
  const first = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  const reserve = async (key, buyer = 'buyer', productId = watch) => (await first(
    'select public.reserve_kariv_dealer_order($1,$2,$3,$4,$5,$6,$7,3,2200,$8,$9) as id', [
      store, productId, buyer, 'dealer', key, { product_id: productId, quantity: 1, price: 2200, currency: 'EUR' },
      { version: 3, dealer_id: 'dealer', purchase_route: 'dealer_direct' }, { country: 'DE', deliveryEstimate: { countryCode: 'DE' } }, '2026-01-01',
    ])).id;
  const stock = async () => (await first('select stock_quantity from public.products')).stock_quantity;
  const accept = id => first('select public.accept_kariv_direct_order($1,$2,$3) as ok', [store, id, 'dealer']);
  const eligible = id => first('select public.kariv_order_direct_payment_eligible($1,$2,$3) as ok', [store, id, 'dealer']);

  assert.equal((await first("select has_function_privilege('anon','public.kariv_checkout_ready_dealers(uuid)','execute') as ok")).ok, false);
  await db.exec('set role service_role;');
  assert.equal((await first('select count(*)::int as n from public.kariv_checkout_ready_dealers($1)', [store])).n, 1);
  await db.exec('update public.dealer_commerce_profiles set direct_sales_enabled=false;');
  await assert.rejects(reserve('disabled'), /dealer payout/);
  await db.exec('update public.dealer_commerce_profiles set direct_sales_enabled=true;');
  await db.exec('update public.dealer_commerce_profiles set payment_details_verified_at = null;');
  await assert.rejects(reserve('missing-payout'), /dealer payout/);
  assert.equal(await stock(), 1);
  await db.exec("update public.dealer_commerce_profiles set payment_details_verified_at = now(); update public.products set dealer_id = 'other';");
  await assert.rejects(reserve('conflict'), /listing has changed/);
  await db.exec('update public.products set dealer_id = null; reset role; alter table public.order_purchase_policy_audits add check (false); set role service_role;');
  await assert.rejects(reserve('rollback'), /check constraint/);
  assert.equal((await first('select count(*)::int as n from public.orders')).n, 0);
  assert.equal(await stock(), 1);
  await db.exec('reset role; alter table public.order_purchase_policy_audits drop constraint order_purchase_policy_audits_check; set role service_role;');
  const id = await reserve('same-key');
  assert.equal(await reserve('same-key'), id);
  await assert.rejects(reserve('competing', 'other-buyer'), /listing has changed/);
  assert.equal(await stock(), 0);
  assert.equal((await first('select count(*)::int as n from public.order_purchase_policy_audits')).n, 1);
  assert.equal((await first('select count(*)::int as n from public.order_payment_instructions')).n, 0);
  await db.exec("update public.dealer_commerce_profiles set refund_status='overdue';");
  await assert.rejects(accept(id), /unavailable/);
  await db.exec("update public.dealer_commerce_profiles set refund_status='clear';");
  await db.query("insert into public.disputes values($1,'open')", [id]);
  await assert.rejects(accept(id), /unavailable/);
  await db.exec("update public.disputes set status='resolved';");
  await db.query("update public.orders set reservation_expires_at=now()-interval '1 second' where id=$1",[id]);
  await assert.rejects(accept(id), /no longer awaiting/);
  await db.query("update public.orders set reservation_expires_at=now()+interval '1 day' where id=$1",[id]);
  await db.query('update public.order_purchase_policy_audits set ordinary_marketplace=false where order_id=$1',[id]);
  await assert.rejects(accept(id), /payout changed/); // Original terms exclude this new entry-level seller.
  await db.query('update public.order_purchase_policy_audits set ordinary_marketplace=true where order_id=$1',[id]);
  assert.equal((await accept(id)).ok, true);
  assert.match((await first('select instructions from public.order_payment_instructions')).instructions, /Testbank/);
  await db.exec('update public.dealer_commerce_profiles set policy_revision=4;');
  assert.equal((await eligible(id)).ok, false);
  await db.exec('update public.dealer_commerce_profiles set policy_revision=3; reset role;');
  const proof = store + '/' + id + '/buyer/11111111-1111-4111-8111-111111111111.pdf';
  await db.query("insert into storage.objects values ('kariv-payment-proofs', $1)", [proof]);
  await db.exec('set role service_role;');
  await db.exec("update public.disputes set status='under_review';");
  await assert.rejects(first('select public.submit_kariv_payment_proof($1,$2,$3,$4)', [store,id,'buyer',proof]), /eligibility changed/);
  await db.exec("update public.disputes set status='resolved';");
  assert.equal((await first('select public.submit_kariv_payment_proof($1,$2,$3,$4) as ok', [store,id,'buyer',proof])).ok, true);
  await db.exec('update public.dealer_commerce_profiles set direct_sales_enabled=false;');
  await assert.rejects(first('select public.confirm_kariv_direct_payment_received($1,$2,$3)', [store,id,'dealer']), /eligibility changed/);
  await db.exec('update public.dealer_commerce_profiles set direct_sales_enabled=true;');
  assert.equal((await first('select public.confirm_kariv_direct_payment_received($1,$2,$3) as ok', [store,id,'dealer'])).ok,true);
  assert.equal((await first('select purchase_status from public.orders where id=$1', [id])).purchase_status, 'paid');
  await assert.rejects(accept(id), /no longer awaiting/);

  const legacy = await first(`insert into public.orders(store_id, buyer_user_id, dealer_user_id, products, total_amount, currency,
    inventory_reserved, purchase_policy_snapshot, purchase_status, escrow_status, purchase_route, purchase_policy_version)
    select store_id, buyer_user_id, dealer_user_id, products, total_amount, currency, true, purchase_policy_snapshot,
      'awaiting_seller_confirmation', 'pending_review', 'dealer_direct', 2 from public.orders where id=$1 returning id`, [id]);
  await db.query("update public.orders set purchase_policy_snapshot = '{}' where id=$1", [legacy.id]);
  await assert.rejects(accept(legacy.id), /audit review/);
  await db.query('update public.orders set purchase_policy_snapshot = $1 where id=$2',
    [{ version: 2, dealer_id: 'dealer', purchase_route: 'dealer_direct' }, legacy.id]);
  await assert.rejects(accept(legacy.id), /Another order/);
  const legacyWatch = '33333333-3333-4333-8333-333333333333';
  await db.query("insert into public.products select $1,store_id,null,'previous-dealer',0,status,price,sale_price,currency,updated_at from public.products where id=$2", [legacyWatch,watch]);
  await db.query("update public.orders set products=jsonb_set(products,'{0,product_id}',to_jsonb($1::text)) where id=$2", [legacyWatch,legacy.id]);
  await assert.rejects(accept(legacy.id), /original dealer assignment/);
  await db.query("update public.products set dealer_user_id='dealer' where id=$1", [legacyWatch]);
  assert.equal((await accept(legacy.id)).ok, true);
  assert.equal((await first('select dealer_policy_revision::int as rev from public.order_purchase_policy_audits where order_id=$1', [legacy.id])).rev, 3);
  assert.equal(await stock(), 0);

  const secondWatch = '22222222-2222-4222-8222-222222222222';
  await db.query("insert into public.products select $1, store_id, dealer_id, dealer_user_id, 1, status, price, sale_price, currency, '2026-01-01' from public.products where id=$2", [secondWatch, watch]);
  const unpaid = await reserve('expiring', 'second-buyer', secondWatch);
  await db.query("update public.orders set reservation_expires_at = now()-interval '1 day' where id=$1", [unpaid]);
  assert.equal((await first('select public.expire_kariv_unaccepted_orders($1) as n', [store])).n, 1);
  assert.equal((await first('select stock_quantity from public.products where id=$1',[secondWatch])).stock_quantity, 1);
  assert.equal((await first('select purchase_status from public.orders where id=$1',[unpaid])).purchase_status, 'cancelled');
  assert.equal((await first('select public.expire_kariv_unaccepted_orders($1) as n', [store])).n, 0);
  assert.equal((await first('select purchase_status from public.orders where id=$1',[legacy.id])).purchase_status, 'awaiting_payment');
});

async function escrowDatabase(t) {
  const db = await existingDatabase(t);
  await db.exec(`
    alter table public.dealer_commerce_profiles add column escrow_enabled boolean default true;
    create table public.store_payment_destinations (store_id uuid,purchase_route text,iban text,beneficiary_name text,
      bank_name text,bic text,verified_at timestamptz, primary key(store_id,purchase_route));
    grant select, insert, update on public.store_payment_destinations to service_role;
    insert into public.store_payment_destinations values
      ('${store}','escrow','DE89370400440532013000','Kariv Glamour s.r.o.','Verified Bank',null,now());
  `);
  const sql = await migration('20261208090000_kariv_guest_escrow_checkout.sql');
  await db.exec(sql); await db.exec(sql);
  return db;
}

test('a guest purchase atomically issues verified Kariv transfer details and protects its stock and contact data', async t => {
  const db = await escrowDatabase(t);
  const one = async (s, a=[]) => (await db.query(s,a)).rows[0];
  assert.equal((await one("select has_table_privilege('anon','public.kariv_checkout_contacts','select') as ok")).ok,false);
  assert.equal((await one("select has_function_privilege('authenticated','public.kariv_escrow_bank_instructions(uuid)','execute') as ok")).ok,false);
  const buyer = 'guest_'+'a'.repeat(64);
  const address = { country:'DE', fullName:'Test Buyer',city:'Dresden',street:'Teststr. 1',postalCode:'01067' };
  const reserve = (productId, key, user = buyer, timestamp='2026-01-01', email='test@example.test') => one(
    'select public.reserve_kariv_escrow_order($1,$2,$3,$4,$5,$6,$7,2200,$8,$9,$10,$11,$12) as id',
    [store,productId,user,'dealer',key,{product_id:productId,price:2200,currency:'EUR',quantity:1},
      {version:4,purchase_route:'escrow',dealer_id:'dealer'},address,timestamp,address,email,'c'.repeat(64)]);
  const ready = async () => (await one('select count(*)::int as n from public.kariv_escrow_checkout_ready_dealers($1)',[store])).n;
  await db.exec('set role service_role');
  assert.equal(await ready(),1);
  assert.equal((await one('select count(*)::int as n from public.kariv_escrow_checkout_ready_dealers($1)',[watch])).n,0);
  for (const [invalid, reset] of [
    ["beneficiary_name='Private Dealer'","beneficiary_name='Kariv Glamour s.r.o.'"],
    ["iban='DE89370400440532013001'","iban='DE89370400440532013000'"],
    ["verified_at=null","verified_at=now()"],
  ]) {
    await db.exec('update public.store_payment_destinations set '+invalid);
    assert.equal(await ready(),0);
    await assert.rejects(reserve(watch,'attempt'),/Protected checkout is unavailable/);
    await db.exec('update public.store_payment_destinations set '+reset);
  }
  await db.exec("update public.dealer_commerce_profiles set escrow_enabled=false");
  assert.equal(await ready(),0);
  await db.exec("update public.dealer_commerce_profiles set escrow_enabled=true, compliance_status='review'");
  assert.equal(await ready(),0);
  await db.exec("update public.dealer_commerce_profiles set compliance_status='clear', refund_status='overdue'");
  assert.equal(await ready(),0);
  await db.exec("update public.dealer_commerce_profiles set refund_status='clear', direct_sales_enabled=false, payment_details_verified_at=null");
  assert.equal(await ready(),1);
  await db.exec("reset role; alter table public.kariv_checkout_contacts add constraint simulated_failure check(false); set role service_role");
  await assert.rejects(reserve(watch,'attempt'),/simulated_failure/);
  assert.equal((await one('select stock_quantity from public.products')).stock_quantity,1);
  await db.exec("reset role; alter table public.kariv_checkout_contacts drop constraint simulated_failure; set role service_role");
  const {id} = await reserve(watch,'attempt');
  assert.equal((await reserve(watch,'attempt')).id,id);
  await assert.rejects(reserve(watch,'other','other-buyer'),/listing has changed/i);
  const sale = await one("select * from public.orders where id=$1",[id]);
  assert.equal(sale.purchase_status,'awaiting_payment'); assert.equal(sale.purchase_route,'escrow'); assert.equal(sale.escrow_status,'dealer_accepted');
  assert.equal(sale.buyer_user_id,buyer); assert.equal(sale.currency,'EUR'); assert.equal(Number(sale.total_amount),2200);
  const details = await one("select instructions from public.order_payment_instructions where order_id=$1",[id]);
  assert.match(details.instructions,/Kariv Glamour s.r.o./); assert.match(details.instructions,/Verified Bank/);
  const contact = await one('select * from public.kariv_checkout_contacts where order_id=$1',[id]);
  assert.equal(contact.is_guest,true); assert.deepEqual(contact.billing_address,address); assert.equal(contact.email,'test@example.test');
  const payable = async () => (await one('select public.kariv_escrow_order_payable($1,$2) as ok',[store,id])).ok;
  assert.equal(await payable(),true);
  await db.exec("update public.store_payment_destinations set iban='CZ6508000000192000145399'");
  assert.equal(await payable(),false);
  await db.exec("update public.store_payment_destinations set iban='DE89370400440532013000'");
  await db.query("update public.orders set reservation_expires_at=now()-interval '1 minute' where id=$1",[id]);
  assert.equal(await payable(), false);
  assert.equal((await one('select public.expire_kariv_unaccepted_orders($1) as n',[store])).n,0);
  assert.equal((await one('select stock_quantity from public.products')).stock_quantity,0);
  const proof = store+'/'+id+'/'+buyer+'/11111111-1111-4111-8111-111111111111.pdf';
  await db.exec('reset role');
  await db.query("insert into storage.objects values ('kariv-payment-proofs',$1)",[proof]);
  await db.exec('set role service_role');
  await assert.rejects(one('select public.submit_kariv_escrow_proof($1,$2,$3,$4)',[store,id,'other-buyer',proof]),/Order not found/);
  assert.equal((await one('select public.submit_kariv_escrow_proof($1,$2,$3,$4) as ok',[store,id,buyer,proof])).ok,true);
  for (const n of [2,3,4]) {
    const extra = '11111111-1111-4111-8111-11111111111'+n;
    await db.query("insert into public.products select $1,store_id,dealer_id,dealer_user_id,1,status,price,sale_price,currency,'2026-01-01' from public.products where id=$2",[extra,watch]);
    const attempt = reserve(extra,'extra'+n,'guest_'+String(n).repeat(64));
    if(n===4) await assert.rejects(attempt,/reservation limit/i); else await attempt;
  }
  const foreign = '11111111-1111-4111-8111-999999999999';
  await db.query("insert into public.products select $1,store_id,dealer_id,dealer_user_id,1,status,price,sale_price,'CHF','2026-01-01' from public.products where id=$2",[foreign,watch]);
  await assert.rejects(reserve(foreign,'foreign-currency','registered-buyer'), /listing has changed/i);
  const untouched = await one('select stock_quantity,status,currency from public.products where id=$1',[foreign]);
  assert.deepEqual(untouched,{stock_quantity:1,status:'active',currency:'CHF'});

});

test('a confirmed request can become one voluntary protected offer under verified dealer authority', async t => {
  const db = await escrowDatabase(t);
  const install = await migration('20261228090000_issue_kariv_dealer_invoice.sql');
  await db.exec(install);
  await db.exec(install);
  const one = async (sql,args=[]) => (await db.query(sql,args)).rows[0];
  const signature = 'public.issue_kariv_dealer_invoice(uuid,uuid,text,jsonb,timestamptz)';
  for (const role of ['anon','authenticated','service_role']) {
    assert.equal((await one("select has_function_privilege($1,$2,'execute') as ok",[role,signature])).ok, role === 'service_role');
  }
  await db.exec('set role service_role');
  const address = { country:'DE', city:'Berlin', street:'Testweg 1', fullName:'Test Buyer', postalCode:'10115' };
  const policy = { version:4, origin:'availability_request', purchase_route:'manual_review', payment_due:false,
    seller_type:'dealer', dealer_id:'dealer', seller_name:'Dealer GmbH', confirmed_at:'2026-01-01T12:00:00Z',
    confirmed_by:'staff', confirmation_reference:'Dealer call 123' };
  const invoice = { number:'F-100', address:'Testweg 2, Berlin', tax_id:'TEST', delivery:'Upon payment',
    mandate:'Signed mandate 100', seller:'Dealer GmbH', authorized:true };
  const line = { product_id:watch, currency:'EUR', quantity:1, price:2200, vat_rate:19, net_amount:1848.74, vat_amount:351.26 };
  const createRequest = async (item=line) => (await one(`insert into public.orders(
    store_id,buyer_user_id,dealer_user_id,products,total_amount,currency,payment_method,escrow_status,purchase_route,
    purchase_status,buyer_selected_protection,purchase_policy_version,purchase_policy_snapshot,shipping_status,shipping_address,inventory_reserved)
    values($1,'buyer','dealer',$2,2200,'EUR','bank_transfer','pending_review','manual_review','awaiting_seller_confirmation',
      false,4,$3,'not_shipped',$4,false) returning id`,[store,JSON.stringify([item]),policy,address])).id;
  const addContact = id => db.query(`insert into public.kariv_checkout_contacts(order_id,store_id,email,billing_address,is_guest)
    values($1,$2,'test@example.test',$3,false)`,[id,store,address]);
  const id = await createRequest();
  const issue = async ({ tenant=store, orderId=id, data=invoice, staff='admin', at='2026-01-01' }={}) =>
    (await one('select public.issue_kariv_dealer_invoice($1,$2,$3,$4,$5) as ok',[tenant,orderId,staff,data,at])).ok;
  const stock = async () => (await one('select stock_quantity from products where id=$1',[watch])).stock_quantity;
  assert.equal(await issue(),false); // A staged or incomplete request cannot expose bank instructions.
  await addContact(id);
  for (const changes of [{tenant:watch},{staff:' '},{at:'2026-01-02'},...[{authorized:false},{seller:'Other'},
    {mandate:''},{number:null},{bank:'untrusted'}].map(extra => ({data:{...invoice,...extra}}))]) {
    assert.equal(await issue(changes), false);
  }
  for (const [column,value,valid] of [
    ['purchase_policy_snapshot',{...policy,origin:'legacy'},policy],
    ['purchase_policy_snapshot',{...policy,confirmed_at:null},policy],
    ['purchase_policy_snapshot',{...policy,confirmation_reference:''},policy],
    ['purchase_policy_snapshot',{...policy,dealer_id:'other'},policy],
    ['shipping_address',{...address,country:'AT'},address],
    ['products',JSON.stringify([{...line,vat_rate:0}]),JSON.stringify([line])],
    ['products',JSON.stringify([{...line,vat_amount:100}]),JSON.stringify([line])],
    ['products',JSON.stringify([line,line]),JSON.stringify([line])],
  ]) {
    const change = data => db.query('update orders set '+column+'=$1 where id=$2',[data,id]);
    await change(value);
    assert.equal(await issue(),false);
    await change(valid);
  }
  for (const [table,invalid,valid] of [
    ['dealer_applications',"status='pending'","status='approved'"],
    ['dealer_applications',"company_name='Another'","company_name='Dealer GmbH'"],
    ['dealer_commerce_profiles',"refund_status='hold'","refund_status='clear'"],
    ['store_payment_destinations','verified_at=null','verified_at=now()'],
    ['store_payment_destinations',"beneficiary_name='Other'","beneficiary_name='Kariv Glamour s.r.o.'"],
    ['products','stock_quantity=0','stock_quantity=1'],
    ['products','sale_price=1900','sale_price=2200'],
    ['products',"dealer_id='other'",'dealer_id=null'],
  ]) {
    await db.exec('update '+ table +' set '+invalid);
    assert.equal(await issue(),false);
    await db.exec('update '+ table +' set '+valid);
  }
  await db.exec('reset role; alter table order_payment_instructions add constraint simulate_failure check (false); set role service_role');
  await assert.rejects(issue(), /simulate_failure/);
  assert.equal(await stock(),1);
  assert.equal((await one('select count(*)::int as n from order_purchase_policy_audits')).n,0);
  assert.equal((await one('select count(*)::int as n from order_payment_instructions')).n,0);
  await db.exec('reset role; alter table order_payment_instructions drop constraint simulate_failure; set role service_role');
  assert.equal(await issue(),true);
  assert.equal(await issue(),false);
  assert.equal(await stock(),0);
  const row = await one(`select *,reservation_expires_at=(purchase_policy_snapshot#>>'{invoice,issued_at}')::timestamptz
    +interval '24 hours' as valid_deadline from orders where id=$1`,[id]);
  assert.equal(row.valid_deadline,true);
  assert.equal(row.inventory_reserved,true);
  assert.equal(row.purchase_status,'awaiting_payment');
  assert.equal(row.escrow_status,'dealer_accepted');
  assert.equal(row.purchase_route,'escrow');
  assert.equal(row.purchase_policy_snapshot.review_days,14);
  assert.equal(row.purchase_policy_snapshot.payment_due,false);
  assert.equal(row.purchase_policy_snapshot.confirmation_reference,policy.confirmation_reference);
  assert.deepEqual(row.purchase_policy_snapshot.invoice,{...invoice,issued_by:'admin',issued_at:row.purchase_policy_snapshot.invoice.issued_at});
  assert.doesNotMatch(JSON.stringify(row),/IBAN/);
  assert.equal((await one('select public.kariv_escrow_order_payable($1,$2) as ok',[store,id])).ok,true);
  assert.equal((await one('select count(*)::int as n from order_purchase_policy_audits')).n,1);
  const other = '11111111-1111-4111-8111-222222222222';
  await db.query("insert into public.products select $1,store_id,dealer_id,dealer_user_id,1,status,price,sale_price,currency,'2026-01-01' from public.products where id=$2",[other,watch]);
  const next = await createRequest({...line,product_id:other});
  await addContact(next);
  assert.equal(await issue({orderId:next,data:{...invoice,number:'f-100'}}),false);
  assert.equal(await issue({orderId:next,data:{...invoice,number:'F-101'}}),true);
});
