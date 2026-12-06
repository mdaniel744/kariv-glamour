// Runs against a disposable in-memory PostgreSQL database. Supply a local
// @electric-sql/pglite entrypoint via KARIV_TEST_PGLITE_MODULE when needed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const { PGlite } = await import(process.env.KARIV_TEST_PGLITE_MODULE || '@electric-sql/pglite');
const migration = name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
const store = '7efd71bc-0287-4f40-8a2f-1de330c49522';
const watch = '11111111-1111-4111-8111-111111111111';

test('reserve, accept, reveal bank instructions, submit proof and confirm a dealer purchase', async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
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
