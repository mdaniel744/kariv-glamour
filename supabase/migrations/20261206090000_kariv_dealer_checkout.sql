-- The verified dealer sells directly. This migration does not set or verify
-- bank accounts and never replaces instructions that a buyer has already seen.
begin;
set local lock_timeout = '5s';

-- Existing audited orders retain the original underwriting and approved amount.
alter table public.order_purchase_policy_audits add column if not exists ordinary_marketplace boolean not null default false;

create or replace function public.kariv_checkout_ready_dealers(p_store_id uuid)
returns table(dealer_user_id text, policy_revision bigint)
language sql stable security definer set search_path = ''
as $$
  select p.dealer_user_id, p.policy_revision
  from public.dealer_commerce_profiles p
  join kariv_publication_private.verified_dealers() v on v.dealer_id = p.dealer_user_id
  where p.store_id = p_store_id and p_store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    and p.direct_sales_enabled and p.seller_verified
    and not exists (select 1 from public.disputes d join public.orders o on o.id = d.order_id
      where o.store_id = p.store_id and o.dealer_user_id = p.dealer_user_id and d.status in ('open', 'under_review'))
    and p.compliance_status = 'clear' and p.refund_status = 'clear'
    and p.payment_details_verified_at is not null
    and nullif(btrim(p.payment_beneficiary_name), '') is not null
    and p.payment_iban ~ '^[A-Z]{2}[A-Z0-9]{13,32}$'
    and nullif(btrim(p.payment_bank_name), '') is not null;
$$;

-- Historic audited direct orders remain subject to the original tier/amount
-- restrictions. New ordinary purchases use the dealer's explicit enabled payout.
create or replace function public.kariv_order_direct_payment_eligible(p_store_id uuid, p_order_id uuid, p_dealer_user_id text)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  audit public.order_purchase_policy_audits%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || p_dealer_user_id, 0));
  select a.* into audit from public.order_purchase_policy_audits a
    join public.orders o on o.id = a.order_id and o.store_id = a.store_id and o.dealer_user_id = a.dealer_user_id
    join public.kariv_checkout_ready_dealers(p_store_id) r on r.dealer_user_id = a.dealer_user_id and r.policy_revision = a.dealer_policy_revision
    where a.order_id = p_order_id and a.store_id = p_store_id and a.dealer_user_id = p_dealer_user_id and o.purchase_route = 'dealer_direct';
  if not found then return false; end if;
  if audit.ordinary_marketplace then return true; end if;
  return public.kariv_dealer_direct_eligible(p_store_id, p_dealer_user_id, audit.source_value_eur, audit.dealer_policy_revision);
end;
$$;

create or replace function public.reserve_kariv_dealer_order(
  p_store_id uuid, p_product_id uuid, p_buyer_user_id text, p_dealer_user_id text,
  p_idempotency_key text, p_line_item jsonb, p_policy jsonb, p_policy_revision bigint,
  p_source_value_eur numeric, p_shipping_address jsonb, p_product_updated_at timestamptz
) returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  watch public.products%rowtype;
  seller text;
  alternate_seller text;
  order_id uuid;
  price numeric;
  currency_code text;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or nullif(btrim(p_buyer_user_id), '') is null or nullif(btrim(p_dealer_user_id), '') is null
    or nullif(btrim(p_idempotency_key), '') is null or length(p_idempotency_key) > 150 then
    raise exception 'Invalid marketplace order.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':' || p_buyer_user_id || ':' || p_idempotency_key, 0));
  select o.id into order_id from public.orders o where o.store_id = p_store_id
    and o.buyer_user_id = p_buyer_user_id and o.idempotency_key = p_idempotency_key;
  if found then return order_id; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || p_dealer_user_id, 0));
  if not exists (select 1 from public.kariv_checkout_ready_dealers(p_store_id) r
    where r.dealer_user_id = p_dealer_user_id and r.policy_revision = p_policy_revision) then
    raise exception using errcode = 'K0001', message = 'The dealer payout is unavailable.';
  end if;
  select * into watch from public.products where id = p_product_id and store_id = p_store_id for update;
  if not found or watch.status is distinct from 'active' or coalesce(watch.stock_quantity, 0) < 1
    or watch.updated_at is distinct from p_product_updated_at then
    raise exception using errcode = 'K0002', message = 'The listing has changed.';
  end if;
  seller := to_jsonb(watch)->>'dealer_id';
  alternate_seller := to_jsonb(watch)->>'dealer_user_id';
  if seller ~ '^[[:space:]]*$' then seller := null; end if;
  if alternate_seller ~ '^[[:space:]]*$' then alternate_seller := null; end if;
  price := case when watch.sale_price > 0 and watch.sale_price < watch.price then watch.sale_price else watch.price end;
  currency_code := upper(btrim(coalesce(nullif(watch.currency, ''), 'EUR')));
  if coalesce(seller, alternate_seller) is distinct from p_dealer_user_id
    or coalesce(alternate_seller, seller) is distinct from p_dealer_user_id
    or price is null or price <= 0 or price is distinct from (p_line_item->>'price')::numeric
    or currency_code is distinct from (p_line_item->>'currency') or p_product_id::text is distinct from (p_line_item->>'product_id')
    or (p_line_item->>'quantity') is distinct from '1'
    or (p_policy->>'version') is distinct from '3'
    or (p_policy->>'purchase_route') is distinct from 'dealer_direct'
    or (p_policy->>'dealer_id') is distinct from p_dealer_user_id then
    raise exception using errcode = 'K0002', message = 'The listing has changed.';
  end if;
  -- The catalogue trigger refuses stock mutations after an order's audit is
  -- active. Decrement under the row lock before creating that audit.
  update public.products set stock_quantity = stock_quantity - 1, updated_at = now() where store_id = p_store_id and id = p_product_id;
  insert into public.orders (store_id, buyer_user_id, dealer_user_id, products, total_amount, currency,
    payment_method, escrow_status, purchase_route, purchase_status, buyer_selected_protection,
    purchase_policy_version, purchase_policy_snapshot, shipping_status, shipping_address,
    idempotency_key, inventory_reserved, reservation_expires_at)
  values (p_store_id, p_buyer_user_id, p_dealer_user_id, jsonb_build_array(p_line_item), price, currency_code,
    'bank_transfer', 'pending_review', 'dealer_direct', 'awaiting_seller_confirmation', false,
    3, p_policy, 'not_shipped', p_shipping_address, p_idempotency_key, true, now() + interval '24 hours')
  returning id into order_id;
  insert into public.order_purchase_policy_audits(order_id, store_id, product_id, dealer_user_id, source_value_eur, dealer_policy_revision, ordinary_marketplace)
    values (order_id, p_store_id, p_product_id, p_dealer_user_id, p_source_value_eur, p_policy_revision, true);
  return order_id;
end;
$$;

create or replace function public.accept_kariv_direct_order(p_store_id uuid, p_order_id uuid, p_dealer_user_id text)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  sale public.orders%rowtype;
  payout public.dealer_commerce_profiles%rowtype;
  audit public.order_purchase_policy_audits%rowtype;
  item_id text;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then raise exception 'Invalid tenant.'; end if;
  select * into strict sale from public.orders where id = p_order_id and store_id = p_store_id and dealer_user_id = p_dealer_user_id for update;
  if sale.purchase_route is distinct from 'dealer_direct' or sale.escrow_status is distinct from 'pending_review'
    or sale.purchase_status is distinct from 'awaiting_seller_confirmation' or sale.payment_reference is not null
    or sale.reservation_expires_at <= now() then
    raise exception 'This order is no longer awaiting dealer acceptance.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || p_dealer_user_id, 0));
  select p.* into payout from public.dealer_commerce_profiles p
    join public.kariv_checkout_ready_dealers(p_store_id) r on r.dealer_user_id = p.dealer_user_id
    where p.store_id = p_store_id and p.dealer_user_id = p_dealer_user_id;
  if not found then raise exception 'Verified dealer payout details are unavailable.'; end if;

  select * into audit from public.order_purchase_policy_audits where order_id = p_order_id and store_id = p_store_id;
  if not found then
    -- Earlier plain inserts reserved the watch but omitted the audit. Recover
    -- only a verifiable, still-unaccepted checkout with no prior instructions.
    item_id := sale.products->0->>'product_id';
    if sale.inventory_reserved is not true or sale.purchase_policy_version is distinct from 2
      or sale.purchase_policy_snapshot->>'version' is distinct from '2'
      or jsonb_array_length(sale.products) is distinct from 1
      or sale.purchase_policy_snapshot->>'dealer_id' is distinct from p_dealer_user_id
      or sale.purchase_policy_snapshot->>'purchase_route' is distinct from 'dealer_direct'
      or item_id is null or item_id !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
      or exists (select 1 from public.order_payment_instructions where order_id = p_order_id) then
      raise exception 'The order requires a payment audit review.';
    end if;
    if not exists (select 1 from public.products w where w.store_id = p_store_id and w.id = item_id::uuid
      and (select count(distinct seller) = 1 and min(seller) = p_dealer_user_id from
        (values (to_jsonb(w)->>'dealer_id'), (to_jsonb(w)->>'dealer_user_id')) ids(seller)
        where seller !~ '^[[:space:]]*$') for update of w) then
      raise exception 'The original dealer assignment could not be verified.';
    end if;
    if exists (select 1 from public.orders other_sale
      where other_sale.store_id = p_store_id and other_sale.id <> p_order_id
        and other_sale.products->0->>'product_id' = item_id
        and other_sale.purchase_status is distinct from 'cancelled' and other_sale.escrow_status is distinct from 'cancelled') then
      raise exception 'Another order for this watch requires a payment audit review.';
    end if;
    insert into public.order_purchase_policy_audits(order_id, store_id, product_id, dealer_user_id, source_value_eur, dealer_policy_revision, ordinary_marketplace)
      values (p_order_id, p_store_id, item_id::uuid, p_dealer_user_id,
        case when sale.currency = 'EUR' then sale.total_amount end, payout.policy_revision, true);
  elsif not public.kariv_order_direct_payment_eligible(p_store_id, p_order_id, p_dealer_user_id) then
    raise exception 'The verified payout changed after checkout; review this order before payment.';
  end if;
  insert into public.order_payment_instructions(order_id, store_id, dealer_user_id, instructions)
    values (p_order_id, p_store_id, p_dealer_user_id, concat_ws(E'\n',
      'Kontoinhaber: ' || btrim(payout.payment_beneficiary_name), 'IBAN: ' || btrim(payout.payment_iban),
      case when nullif(btrim(payout.payment_bic), '') is not null then 'BIC/SWIFT: ' || btrim(payout.payment_bic) end,
      'Bank: ' || btrim(payout.payment_bank_name)));
  update public.orders set escrow_status = 'dealer_accepted', purchase_status = 'awaiting_payment',
    reservation_expires_at = now() + interval '24 hours', updated_at = now() where id = p_order_id and store_id = p_store_id;
  return true;
end;
$$;

-- Proof submission and payment receipt use the immutable order's policy.
create or replace function public.submit_kariv_payment_proof(
  p_store_id uuid,
  p_order_id uuid,
  p_buyer_user_id text,
  p_proof_key text
) returns boolean
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_order public.orders%rowtype;
  v_audit public.order_purchase_policy_audits%rowtype;
  v_expected_prefix text;
  v_file_name text;
  v_deadline timestamptz;
  v_prior_submissions bigint;
begin
  if p_store_id <> '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then
    raise exception 'This payment-proof function is restricted to the Kariv tenant.';
  end if;
  if nullif(trim(p_buyer_user_id), '') is null or p_buyer_user_id !~ '^[A-Za-z0-9_-]{1,128}$' then
    raise exception 'Invalid buyer reference.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
    and store_id = p_store_id
    and buyer_user_id = p_buyer_user_id
  for update;
  if not found then raise exception 'Order not found.'; end if;
  -- Re-submitting the same order never pushes review out indefinitely. A
  -- first proof receives 72 hours; subsequent corrections keep that bound.
  v_deadline := coalesce(v_order.payment_review_deadline, now() + interval '72 hours');

  if v_order.escrow_status is distinct from 'dealer_accepted'
    or v_order.purchase_status is distinct from 'awaiting_payment'
    or v_order.payment_method is distinct from 'bank_transfer'
    or nullif(trim(v_order.payment_reference), '') is not null
  then
    raise exception 'Payment proof can only be submitted for an order awaiting a bank transfer.';
  end if;

  if not exists (
    select 1 from public.order_payment_instructions
    where order_id = p_order_id and store_id = p_store_id
  ) then
    raise exception 'Verified payment details are unavailable.';
  end if;

  select * into v_audit
  from public.order_purchase_policy_audits
  where order_id = p_order_id and store_id = p_store_id;
  if not found then raise exception 'The checkout policy assessment is unavailable.'; end if;
  if v_audit.dealer_user_id is distinct from v_order.dealer_user_id then
    raise exception 'The seller policy assessment no longer matches this order.';
  end if;

  if v_order.purchase_route = 'dealer_direct' then
    if v_order.dealer_user_id is null or public.kariv_order_direct_payment_eligible(p_store_id, p_order_id, v_order.dealer_user_id) is not true then
      raise exception 'Dealer direct-payment eligibility changed before proof submission.';
    end if;
  elsif v_order.purchase_route = 'escrow' then
    if v_order.dealer_user_id is null or public.kariv_dealer_protected_eligible(
      p_store_id, v_order.dealer_user_id, v_audit.dealer_policy_revision
    ) is not true then
      raise exception 'Dealer protected-payment eligibility changed before proof submission.';
    end if;
  elsif v_order.purchase_route is distinct from 'kariv_direct' or v_order.dealer_user_id is not null then
    raise exception 'The purchase route is not valid for payment-proof submission.';
  end if;

  v_expected_prefix := p_store_id::text || '/' || p_order_id::text || '/' || p_buyer_user_id || '/';
  if left(p_proof_key, char_length(v_expected_prefix)) <> v_expected_prefix then
    raise exception 'The payment-proof object is not owned by this order.';
  end if;
  v_file_name := substring(p_proof_key from char_length(v_expected_prefix) + 1);
  if v_file_name !~ '^[0-9a-fA-F-]{36}\.(pdf|webp)$' or position('/' in v_file_name) > 0 then
    raise exception 'Invalid payment-proof object key.';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'kariv-payment-proofs' and name = p_proof_key
  ) then
    raise exception 'The private payment-proof object does not exist.';
  end if;

  select count(*) into v_prior_submissions
  from public.order_payment_proof_events
  where store_id = p_store_id
    and order_id = p_order_id
    and event_type = 'submitted';
  if v_prior_submissions >= 3 then
    raise exception 'The maximum number of payment-proof submissions has been reached. Contact Kariv support.';
  end if;

  update public.orders
  set payment_reference = p_proof_key,
      reservation_expires_at = v_deadline,
      payment_review_deadline = v_deadline,
      updated_at = now()
  where id = p_order_id and store_id = p_store_id;

  insert into public.order_payment_proof_events (
    store_id, order_id, proof_key, event_type, recorded_by
  ) values (
    p_store_id, p_order_id, p_proof_key, 'submitted', p_buyer_user_id
  );

  insert into public.order_messages (
    order_id, sender, sender_user_id, recipient_role,
    subject, message, kind, is_read
  ) values (
    p_order_id, 'buyer', p_buyer_user_id, 'buyer',
    'Payment sent', 'Buyer submitted proof of payment.', 'payment_sent', false
  );

  return true;
end;
$$;

create or replace function public.confirm_kariv_direct_payment_received(
  p_store_id uuid,
  p_order_id uuid,
  p_dealer_user_id text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_audit public.order_purchase_policy_audits%rowtype;
begin
  if p_store_id <> '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then
    raise exception 'This payment-confirmation function is restricted to the Kariv tenant.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
    and store_id = p_store_id
    and dealer_user_id = p_dealer_user_id
  for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.purchase_route is distinct from 'dealer_direct'
    or v_order.escrow_status is distinct from 'dealer_accepted'
    or v_order.purchase_status is distinct from 'awaiting_payment'
    or nullif(trim(v_order.payment_reference), '') is null
  then
    raise exception 'This direct order is not ready for payment confirmation.';
  end if;

  select * into v_audit
  from public.order_purchase_policy_audits
  where order_id = p_order_id and store_id = p_store_id;
  if not found or public.kariv_order_direct_payment_eligible(p_store_id, p_order_id, p_dealer_user_id) is not true then
    raise exception 'Dealer direct-payment eligibility changed before confirmation.';
  end if;

  update public.orders
  set escrow_status = 'funds_secured',
      purchase_status = 'paid',
      inventory_reserved = false,
      reservation_expires_at = null,
      updated_at = now()
  where id = p_order_id and store_id = p_store_id;
  return true;
end;
$$;

-- Only release new reservations before the dealer has accepted. Once bank
-- details have been disclosed, a buyer might already have sent a transfer.
create or replace function public.expire_kariv_unaccepted_orders(p_store_id uuid)
returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  pending_id uuid;
  released integer := 0;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then raise exception 'Invalid tenant.'; end if;
  for pending_id in
    select o.id from public.orders o
    where o.store_id = p_store_id and o.purchase_policy_version = 3 and o.purchase_route = 'dealer_direct'
      and o.escrow_status = 'pending_review' and o.purchase_status = 'awaiting_seller_confirmation'
      and o.inventory_reserved and o.reservation_expires_at <= now() and o.payment_reference is null
      and exists (select 1 from public.order_purchase_policy_audits a where a.order_id = o.id and a.ordinary_marketplace)
      and not exists (select 1 from public.order_payment_instructions i where i.order_id = o.id)
    order by o.reservation_expires_at limit 100 for update of o skip locked
  loop
    if public.cancel_kariv_order_before_payment(p_store_id, pending_id) then released := released + 1; end if;
  end loop;
  return released;
end;
$$;

revoke all on function public.expire_kariv_unaccepted_orders(uuid), public.kariv_checkout_ready_dealers(uuid), public.kariv_order_direct_payment_eligible(uuid,uuid,text),
  public.reserve_kariv_dealer_order(uuid,uuid,text,text,text,jsonb,jsonb,bigint,numeric,jsonb,timestamptz),
  public.submit_kariv_payment_proof(uuid,uuid,text,text), public.confirm_kariv_direct_payment_received(uuid,uuid,text),
  public.accept_kariv_direct_order(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.expire_kariv_unaccepted_orders(uuid), public.kariv_checkout_ready_dealers(uuid), public.kariv_order_direct_payment_eligible(uuid,uuid,text),
  public.reserve_kariv_dealer_order(uuid,uuid,text,text,text,jsonb,jsonb,bigint,numeric,jsonb,timestamptz),
  public.submit_kariv_payment_proof(uuid,uuid,text,text), public.confirm_kariv_direct_payment_received(uuid,uuid,text),
  public.accept_kariv_direct_order(uuid,uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
