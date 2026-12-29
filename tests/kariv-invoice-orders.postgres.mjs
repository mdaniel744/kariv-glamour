// A disposable in-memory database using the same stock guard, cancellation,
// guest contacts and payout checks as the production checkout.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const { PGlite } = await import(process.env.KARIV_TEST_PGLITE_MODULE || '@electric-sql/pglite');
const migration = name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
const store = '7efd71bc-0287-4f40-8a2f-1de330c49522';
const watch = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const guest = 'guest_' + 'a'.repeat(64);
const address = { country:'DE', city:'Berlin', postalCode:'10115', street:'Testweg 1', fullName:'Test Buyer' };
const line = { product_id:watch, currency:'EUR', quantity:1, price:2200, vat_rate:19, net_amount:1848.74, vat_amount:351.26 };
const policy = { version:4, purchase_route:'invoice_order', dealer_id:'dealer', seller_type:'dealer', seller_name:'Dealer GmbH' };
const invoice = { number:'F-150', seller:'Dealer GmbH', authorized:true, mandate:'Mandate 1', address:'Testweg 2, Berlin',
  tax_id:'TEST', delivery:'Upon payment' };

async function setup(t) {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema kariv_publication_private;
    create table public.stores(id uuid primary key, owner_user_id text);
    create table public.dealer_applications(store_id uuid, dealer_user_id text, status text, company_name text, created_at timestamptz);
    create table public.dealer_commerce_profiles(store_id uuid, dealer_user_id text, policy_revision bigint, compliance_status text,
      refund_status text, escrow_enabled bool);
    create table public.disputes(order_id uuid, status text);
    create table public.products(id uuid primary key, store_id uuid, dealer_id text, dealer_user_id text, stock_quantity int, status text,
      price numeric, sale_price numeric, currency text, updated_at timestamptz);
    create table public.orders(id uuid primary key default gen_random_uuid(), store_id uuid, buyer_user_id text, dealer_user_id text,
      products jsonb, total_amount numeric, currency text, payment_method text, escrow_status text, purchase_route text, purchase_status text,
      buyer_selected_protection bool, purchase_policy_version smallint, purchase_policy_snapshot jsonb, shipping_status text, shipping_address jsonb,
      idempotency_key text, inventory_reserved bool, reservation_expires_at timestamptz, payment_reference text, updated_at timestamptz);
    create table public.order_purchase_policy_audits(order_id uuid primary key references public.orders, store_id uuid, product_id uuid,
      dealer_user_id text, source_value_eur numeric, dealer_policy_revision bigint, ordinary_marketplace boolean);
    create table public.order_payment_instructions(order_id uuid primary key, store_id uuid, dealer_user_id text, instructions text);
    create table public.store_payment_destinations(store_id uuid,purchase_route text,iban text,beneficiary_name text,
      bank_name text,bic text,verified_at timestamptz, primary key(store_id,purchase_route));
    grant select, insert, update, delete on all tables in schema public to service_role;
    insert into public.stores values ('${store}', 'owner');
    insert into public.dealer_applications values ('${store}', 'dealer', 'approved', 'Dealer GmbH', now());
    insert into public.products values ('${watch}', '${store}', null, 'dealer', 1, 'active', 2300, 2200, 'EUR','2026-01-01'),
      ('${other}', '${store}', 'dealer', null, 1, 'active', 2300, 2200, 'EUR','2026-01-01');
  `);
  const draft = await migration('20261204090000_protect_kariv_drafts.sql');
  await db.exec(draft.match(/create function kariv_publication_private\.verified_dealers\(\)[\s\S]+?\$verified\$;/i)[0]);
  const routing = await migration('20260921090000_create_purchase_routing.sql');
  for (const fn of ['guard_kariv_reserved_product_mutation','cancel_kariv_order_before_payment']) {
    const start = 'create or replace function public.' + fn + '(';
    await db.exec(start + routing.split(start)[1].split('\n$$;')[0] + '\n$$;');
  }
  await db.exec('create trigger products_kariv_reservation_guard before update or delete on public.products for each row execute function public.guard_kariv_reserved_product_mutation();');
  await db.exec(await migration('20261208090000_kariv_guest_escrow_checkout.sql'));
  const install = await migration('20261229090000_kariv_invoice_orders.sql');
  await db.exec(install);
  await db.exec(install);
  const one = async (sql, params=[]) => (await db.query(sql, params)).rows[0];
  const ready = async (tenant=store) => (await one('select count(*)::int as n from public.kariv_invoice_checkout_ready_dealers($1)',[tenant])).n;
  const stock = async (id=watch) => (await one('select stock_quantity from products where id=$1',[id])).stock_quantity;
  const reserve = async ({id=watch, tenant=store, user=guest, key='attempt', amount=2200, item={}, terms={}, shipping=address,
    billing=address, email='buyer@example.test', stamp='2026-01-01', network='a'.repeat(64)}={}) =>
    (await one('select public.reserve_kariv_invoice_order($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as id',
      [tenant,id,user,'dealer',key,{...line,product_id:id,...item},{...policy,...terms},amount,shipping,stamp,billing,email,network])).id;
  const issue = async (id, extra={}, product=watch, stamp=null) => (await one(`
    select public.issue_kariv_dealer_invoice($1,$2,'admin',$3,coalesce($4::timestamptz,(select updated_at from products where id=$5))) as ok`,
    [store,id,{...invoice,...extra},stamp,product])).ok;
  const cancel = async (id, actor=guest, role='buyer', tenant=store) => (await one(
    'select public.cancel_kariv_invoice_order($1,$2,$3,$4) as ok',[tenant,id,actor,role])).ok;
  const bank = () => db.exec(`insert into public.store_payment_destinations values
    ('${store}','escrow','DE89370400440532013000','Kariv Glamour s.r.o.','Verified Bank',null,now())`);
  await db.exec('set role service_role');
  return {db, one, ready, reserve, issue, cancel, bank, stock};
}

test('invoice orders require approved sellers, clear holds, a valid German sale and the Kariv tenant', async t => {
  const {db, one, ready, reserve, stock} = await setup(t);
  const names = ['kariv_invoice_checkout_ready_dealers','reserve_kariv_invoice_order','cancel_kariv_invoice_order','issue_kariv_dealer_invoice'];
  for (const name of names) {
    const checks = await one(`select has_function_privilege('anon',oid,'execute') as anon,
       has_function_privilege('authenticated',oid,'execute') as signed,
       has_function_privilege('service_role',oid,'execute') as server from pg_proc where proname=$1`,[name]);
    assert.deepEqual(checks, {anon:false,signed:false,server:true});
  }
  assert.equal(await ready(),1);
  assert.equal(await ready(watch),0);
  await db.exec(`insert into dealer_commerce_profiles values ('${store}','dealer',3,'clear','clear',true)`);
  for (const [table,bad,good] of [
    ['dealer_applications',"status='pending'","status='approved'"],
    ['stores',"owner_user_id='dealer'","owner_user_id='owner'"],
    ['dealer_commerce_profiles',"refund_status='hold'","refund_status='clear'"],
    ['dealer_commerce_profiles',"compliance_status='hold'","compliance_status='clear'"],
    ['dealer_commerce_profiles','escrow_enabled=false','escrow_enabled=true'],
  ]) {
    await db.exec('update '+table+' set '+bad);
    assert.equal(await ready(),0);
    await assert.rejects(reserve(),{code:'K0001'});
    await db.exec('update '+table+' set '+good);
  }
  for (const invalid of [
    {user:'dealer'},{tenant:watch},{shipping:{...address,country:'AT'}},{shipping:{...address,postalCode:'00000'}},
    {billing:{}},{email:'two@example.test,b@example.test'},{network:'invalid'},{user:'guest_broken'},
    {amount:1},{stamp:null},{stamp:'2026-01-02'},{item:{price:1}},{item:{vat_rate:0}},{item:{net_amount:999}},
    {item:{currency:'CHF'}},{item:{product_id:other}},{item:{quantity:2}},{terms:{purchase_route:'availability_request'}},
    {terms:{seller_name:'Another'}},{terms:{origin:'availability_request'}},
  ]) await assert.rejects(reserve(invalid));
  await db.exec("update products set dealer_id='other' where dealer_user_id='dealer'");
  await assert.rejects(reserve(),{code:'K0002'});
  assert.equal(await stock(),1);
  assert.equal((await one('select count(*)::int as n from orders')).n,0);
});

test('one guest order reserves stock atomically, and only an authorized, verified invoice can make it payable', async t => {
  const {db, one, ready, reserve, issue, cancel, stock, bank} = await setup(t);
  const counts = () => one(`select (select count(*)::int from orders) as orders,
    (select count(*)::int from order_purchase_policy_audits) as audits,
    (select count(*)::int from order_payment_instructions) as instructions`);
  await db.exec('reset role; alter table kariv_checkout_contacts add constraint simulate_failure check(false); set role service_role');
  await assert.rejects(reserve(),/simulate_failure/);
  assert.equal(await stock(),1);
  assert.deepEqual(await counts(),{orders:0,audits:0,instructions:0});
  await db.exec('reset role; alter table kariv_checkout_contacts drop constraint simulate_failure; set role service_role');

  const id = await reserve({terms:{invoice, payment_due:true}, email:'Buyer@example.test'});
  assert.equal(await reserve(),id);
  assert.equal(await stock(),0);
  await assert.rejects(reserve({id:other}), {code:'K0002'});
  await assert.rejects(reserve({key:'different',user:'other'}), {code:'K0002'});
  await assert.rejects(db.query('update products set stock_quantity=1 where id=$1',[watch]),/active checkout reservation/);
  const row = await one('select * from orders where id=$1',[id]);
  assert.equal(row.purchase_policy_snapshot.origin,'invoice_order');
  assert.equal(row.purchase_policy_snapshot.payment_due,false);
  assert.equal(row.purchase_policy_snapshot.invoice,undefined);
  assert.equal(row.purchase_route,'manual_review');
  assert.equal(row.escrow_status,'pending_review');
  assert.equal(row.purchase_status,'awaiting_seller_confirmation');
  assert.equal(row.inventory_reserved,true);
  assert.equal(row.reservation_expires_at,null);
  assert.deepEqual((await one('select email,billing_address,is_guest from kariv_checkout_contacts where order_id=$1',[id])),
    {email:'buyer@example.test',billing_address:address,is_guest:true});
  assert.equal(await issue(id),false);
  await bank();
  for (const extra of [{authorized:false},{seller:'Other'},{mandate:''},{number:null},{iban:'unverified'}]) {
    assert.equal(await issue(id,extra),false);
  }
  assert.equal(await issue(id,{},watch,'2026-01-01'),false);
  await db.query("insert into disputes values($1,'open')",[id]);
  assert.equal(await ready(),0);
  assert.equal(await issue(id),false);
  await db.exec("update disputes set status='resolved'; update store_payment_destinations set verified_at=null");
  assert.equal(await issue(id),false);
  await db.exec("update store_payment_destinations set verified_at=now(); update order_purchase_policy_audits set ordinary_marketplace=false");
  assert.equal(await issue(id),false);
  await db.exec('update order_purchase_policy_audits set ordinary_marketplace=true');
  await db.exec('reset role; alter table order_payment_instructions add constraint simulate_failure check(false); set role service_role');
  await assert.rejects(issue(id), /simulate_failure/);
  assert.deepEqual(await counts(),{orders:1,audits:1,instructions:0});
  await db.exec('reset role; alter table order_payment_instructions drop constraint simulate_failure; set role service_role');

  assert.equal(await issue(id),true);
  assert.equal(await issue(id),false);
  assert.equal(await reserve(),id);
  assert.equal(await cancel(id),false);
  assert.equal(await stock(),0);
  assert.deepEqual(await counts(),{orders:1,audits:1,instructions:1});
  const payable = await one(`select *, reservation_expires_at=(purchase_policy_snapshot#>>'{invoice,issued_at}')::timestamptz
      +interval '24 hours' as valid_deadline from orders where id=$1`,[id]);
  assert.equal(payable.purchase_policy_snapshot.payment_due,true);
  assert.equal(payable.purchase_policy_snapshot.invoice.number,invoice.number);
  assert.equal(payable.purchase_route,'escrow');
  assert.equal(payable.purchase_status,'awaiting_payment');
  assert.equal(payable.valid_deadline,true);
  assert.doesNotMatch(JSON.stringify(payable),/IBAN/);
  assert.equal((await one('select public.kariv_escrow_order_payable($1,$2) as ok',[store,id])).ok,true);
});

test('cancellation enforces identity and restores only the reserved watch once, including for signed-in buyers', async t => {
  const {one, reserve, issue, cancel, stock, bank} = await setup(t);
  const id = await reserve();
  for (const args of [['intruder','buyer'],['intruder','dealer'],[guest,'dealer'],['dealer','buyer'],
    ['','admin'],['staff',null],['staff','owner'],[guest,'buyer',other]]) {
    assert.equal(await cancel(id,...args),false);
  }
  assert.equal(await stock(),0);
  assert.equal(await cancel(id),true);
  assert.equal(await cancel(id),false);
  assert.equal(await stock(),1);
  await bank();
  assert.equal(await issue(id),false);
  const row = await one('select * from orders where id=$1',[id]);
  assert.equal(row.purchase_status,'cancelled');
  assert.equal(row.purchase_policy_snapshot.cancelled_role,'buyer');
  assert.equal(row.inventory_reserved,false);
  for (const [actor,role] of [['dealer','dealer'],['staff','admin'],['account','buyer']]) {
    const {stamp} = await one('select updated_at::text as stamp from products where id=$1',[watch]);
    const sale = await reserve({user:'account',key:'test-'+role,stamp});
    const contact = await one('select is_guest,guest_network from kariv_checkout_contacts where order_id=$1',[sale]);
    assert.deepEqual(contact,{is_guest:false,guest_network:null});
    assert.equal(await cancel(sale,actor,role),true);
    assert.equal(await stock(),1);
  }
});

test('legacy requests remain voluntary and cannot reuse a dealer invoice number assigned to a binding order', async t => {
  const {db, one, reserve, issue, cancel, stock, bank} = await setup(t);
  await bank();
  const binding = await reserve();
  assert.equal(await issue(binding),true);
  const snapshot = {...policy, origin:'availability_request', purchase_route:'manual_review', payment_due:false};
  const {id} = await one(`insert into orders(store_id,buyer_user_id,dealer_user_id,products,total_amount,currency,payment_method,
    escrow_status,purchase_route,purchase_status,purchase_policy_version,purchase_policy_snapshot,shipping_status,shipping_address,
    inventory_reserved,idempotency_key) values($1,'user','dealer',$2,2200,'EUR','bank_transfer','pending_review','manual_review',
    'awaiting_seller_confirmation',4,$3,'not_shipped',$4,false,'old') returning id`,
    [store,JSON.stringify([{...line,product_id:other}]),snapshot,address]);
  await db.query(`insert into kariv_checkout_contacts(order_id,store_id,email,billing_address,is_guest)
    values($1,$2,'request@example.test',$3,false)`,[id,store,address]);
  await assert.rejects(reserve({user:'user', key:'old', id:other}), {code:'K0002'});
  assert.equal(await cancel(id,'user'),false);
  assert.equal(await issue(id,{number:'R-100'},other),false);
  await db.query('update orders set purchase_policy_snapshot=$1 where id=$2',
    [{...snapshot,confirmed_by:'admin',confirmed_at:'2026-01-01T00:00:00Z',confirmation_reference:'verified'},id]);
  assert.equal(await issue(id,{number:'f-150'},other),false);
  assert.equal(await stock(other),1);
  assert.equal(await issue(id,{number:'R-100'},other),true);
  assert.equal(await stock(other),0);
  const {purchase_policy_snapshot:result} = await one('select purchase_policy_snapshot from orders where id=$1',[id]);
  assert.equal(result.origin,'availability_request');
  assert.equal(result.payment_due,false);
});

test('guest email and active buyer limits apply across listings without blocking safe retries', async t => {
  const {db, one, reserve, stock, bank, issue} = await setup(t);
  const copies = Array.from({length:6}, (_,i) => '33333333-3333-4333-8333-33333333333'+i);
  for (const id of copies) {
    await db.query('insert into products select $1,store_id,null,dealer_user_id,1,status,price,sale_price,currency,updated_at from products where id=$2',[id,watch]);
  }
  const first = await reserve();
  for (const i of [0,1]) await reserve({id:copies[i],user:'guest_'+String(i).repeat(64)});
  assert.equal(await reserve(),first);
  await assert.rejects(reserve({id:other,user:'guest_'+'3'.repeat(64),email:'BUYER@example.test'}),{code:'K0003'});
  assert.equal(await stock(other),1);
  for (const id of copies.slice(2,5)) await reserve({id,user:'signed',key:id});
  await assert.rejects(reserve({id:other,user:'signed'}),{code:'K0003'});
  await bank();
  const {id} = await one("select id from orders where buyer_user_id='signed' and idempotency_key=$1",[copies[2]]);
  assert.equal(await issue(id,{},copies[2]),true);
});
