import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const { PGlite } = await import(process.env.KARIV_TEST_PGLITE_MODULE || '@electric-sql/pglite');
const migration = await readFile(new URL('../supabase/migrations/20261208110000_kariv_protected_review.sql', import.meta.url), 'utf8');
const routing = await readFile(new URL('../supabase/migrations/20260921090000_create_purchase_routing.sql', import.meta.url), 'utf8');
const store = '7efd71bc-0287-4f40-8a2f-1de330c49522';

test('deposit reconciliation, receipt, inspection, disputes and real payout evidence', async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.orders(id uuid primary key default gen_random_uuid(),store_id uuid, buyer_user_id text, dealer_user_id text,
      purchase_policy_version smallint, purchase_route text, escrow_status text,purchase_status text,shipping_status text,
      inventory_reserved boolean,reservation_expires_at timestamptz,payment_reference text,payment_review_deadline timestamptz,
      payment_method text,tracking_number text,delivery_confirmed_at timestamptz,total_amount numeric,currency text,updated_at timestamptz,products jsonb);
    create table public.products(id uuid primary key default gen_random_uuid(),store_id uuid,stock_quantity integer,updated_at timestamptz);
    create table public.disputes(id uuid primary key default gen_random_uuid(),order_id uuid,opened_by text,reason text,description text,
      status text,mediator_notes text,resolved_at timestamptz,resolved_by text);
    create table public.order_financial_events(order_id uuid,event_type text,store_id uuid,dispute_id uuid,purchase_route text,
      amount numeric,currency text,external_reference text,recorded_by text,notes text,unique(order_id,event_type));`);
  await db.exec(routing.match(/create or replace function public\.cancel_kariv_order_before_payment\([\s\S]*?^\$\$;/m)[0]);
  await db.exec(migration);
  await db.exec(migration);
  const value = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
  const make = (version = 4) => value(`insert into orders(store_id,buyer_user_id,dealer_user_id,purchase_policy_version,purchase_route,
    escrow_status,purchase_status,payment_method,payment_reference,total_amount,currency)
    values($1,'guest-a','dealer-a',$2,'escrow','dealer_accepted','awaiting_payment','bank_transfer','verified-file-token',500,'EUR') returning id`, [store,version]);
  const rpc = (name, args) => value('select ' + name + '(' + args.map((_,i) => '$' + (i+1)).join(',') + ')',args);
  const deposit = (id, reference = 'settled transfer 123') => rpc('record_kariv_escrow_deposit',[store,id,'admin',reference]);
  const ship = id => db.query("update orders set escrow_status='shipped',purchase_status='shipped',tracking_number='insured-123' where id=$1",[id]);
  const accept = (id, who='guest-a') => rpc('confirm_kariv_buyer_inspection',[store,id,who]);
  const payout = (id, ref='paid-abc') => rpc('complete_kariv_order_after_review',[store,id,ref,'admin']);
  const open = id => rpc('open_kariv_order_dispute',[store,id,'guest-a','item_not_received','Carrier did not deliver this watch.']);
  const resolve = (dispute, outcome, reference) => rpc('review_kariv_protected_case',[store,dispute,outcome,reference,'Carrier investigation complete','admin']);
  const courier = (id, deliveredAt) => rpc('record_kariv_escrow_delivery',[store,id,'admin','signed carrier receipt #123',deliveredAt]);

  const id = await make();
  assert.equal(await deposit(id,'x'),false);
  await assert.rejects(db.query("update orders set escrow_status='funds_secured' where id=$1",[id]),/reconcile/i);
  assert.equal(await deposit(id),true);
  assert.equal(await deposit(id),false);
  assert.equal(await accept(id),false);
  await ship(id);
  const dispatch = await value('select kariv_dispatched_at from orders where id=$1',[id]);
  assert.equal(await courier(id,new Date(+new Date(dispatch)-1000).toISOString()),false);
  assert.equal(await payout(id),false);
  assert.equal(await accept(id,'another-buyer'),false);
  await assert.rejects(db.query('update orders set buyer_inspection_accepted_at=now() where id=$1',[id]),/authenticated/);
  const issue = await open(id);
  assert.equal(await accept(id),false);
  assert.equal(await resolve(issue,'resume_inspection',null),true);
  assert.equal(await value('select escrow_status from orders where id=$1',[id]),'shipped');
  assert.equal(await accept(id),true);
  assert.equal(await accept(id),true);
  await assert.rejects(open(id),/already accepted/);
  await assert.rejects(db.query("update orders set escrow_status='funds_released' where id=$1",[id]),/recorded payout/);
  await assert.rejects(payout(id,''),/reference/);
  assert.equal(await payout(id),true);
  assert.equal(await payout(id),false);
  assert.equal(await value("select external_reference from order_financial_events where order_id=$1",[id]),'paid-abc');

  const refundId = await make();
  await deposit(refundId);
  const refundCase = await open(refundId);
  assert.equal(await resolve(refundCase,'refund',''),false);
  assert.equal(await resolve(refundCase,'refund','returned transfer 77'),true);
  assert.equal(await value('select escrow_status from orders where id=$1',[refundId]),'cancelled');
  assert.equal(await payout(refundId),false);

  const later = await make();
  await deposit(later);
  await ship(later);
  assert.equal(await courier(later,new Date().toISOString()),true);
  const paused = await open(later);
  assert.equal(await payout(later),false);
  assert.equal(await resolve(paused,'resume_inspection',null),true);
  assert.equal(await payout(later),false);
  // Seed elapsed time as historical data, separately from the live transition functions.
  const aged = await value(`insert into orders(store_id,buyer_user_id,dealer_user_id,purchase_policy_version,purchase_route,escrow_status,
    delivery_confirmed_at,total_amount,currency) values($1,'guest-a','dealer-a',4,'escrow','verified',now()-interval '15 days',500,'EUR') returning id`,[store]);
  await assert.rejects(payout(aged),/inspection/i);
  await db.query(`insert into kariv_escrow_evidence(order_id,bank_check,bank_checked_by,bank_reference,delivery_recorded_by,delivery_reference,delivered_at)
    select id,'payment_received','admin','settled payment','admin','signed receipt',delivery_confirmed_at from orders where id=$1`,[aged]);
  await assert.rejects(open(aged),/outside/i);
  const agedCase = await value("insert into disputes(order_id,status) values($1,'under_review') returning id",[aged]);
  assert.equal(await payout(aged),false);
  assert.equal(await resolve(agedCase,'resume_inspection',null),true);
  assert.equal(await payout(aged),true);
  const legacy = await make(2);
  await db.query("update orders set escrow_status='verified',delivery_confirmed_at=now()-interval '15 days' where id=$1",[legacy]);
  assert.equal(await accept(legacy),false);
  assert.equal(await payout(legacy),true);
  const unpaid = await make();
  const unreserve = () => rpc('release_kariv_unpaid_escrow_reservation',[store,unpaid,'admin','Reconciled bank statement 2026-12-12']);
  const watch = await value('insert into products(store_id,stock_quantity) values($1,0) returning id',[store]);
  await db.query(`update orders set products=$1::jsonb,inventory_reserved=true,reservation_expires_at=now()+interval '1 hour',
    payment_reference=null where id=$2`,[JSON.stringify([{product_id:watch}]),unpaid]);
  await assert.rejects(rpc('cancel_kariv_order_before_payment',[store,unpaid]),/receiving account/);
  assert.equal(await unreserve(),false);
  await db.query("update orders set reservation_expires_at=now()-interval '1 day',payment_reference='submitted-proof' where id=$1",[unpaid]);
  assert.equal(await unreserve(),false);
  await db.query("update orders set payment_reference=null where id=$1",[unpaid]);
  assert.equal(await unreserve(),true);
  assert.equal(await unreserve(),false);
  assert.equal(await value('select stock_quantity from products where id=$1',[watch]),1);
  assert.equal(await value("select has_table_privilege('anon','public.kariv_escrow_evidence','select')"),false);
  assert.equal(await value("select has_function_privilege('authenticated','public.confirm_kariv_buyer_inspection(uuid,uuid,text)','execute')"),false);
});
