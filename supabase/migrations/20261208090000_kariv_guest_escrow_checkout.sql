-- Production data remains untouched during installation. New purchases reserve a single watch.
begin;
set local lock_timeout = '5s';

do $$ begin
  if not exists(select 1 from public.stores where id='7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid) then
    raise exception 'The Kariv store was not found in this database.';
  end if;
end $$;

create table if not exists public.kariv_checkout_contacts (
  order_id uuid primary key references public.orders(id) on delete cascade,
  store_id uuid not null check (store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid),
  email text not null,
  billing_address jsonb not null,
  is_guest boolean not null,
  guest_network text,
  confirmation_claimed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.kariv_checkout_contacts enable row level security;
revoke all on table public.kariv_checkout_contacts from public, anon, authenticated;
grant select, insert, update on table public.kariv_checkout_contacts to service_role;
create index if not exists kariv_checkout_guest_email on public.kariv_checkout_contacts(email,created_at) where is_guest;
create index if not exists kariv_checkout_guest_network on public.kariv_checkout_contacts(guest_network,created_at) where guest_network is not null;

-- Only the server can read bank details, and only for the verified platform-owned escrow destination.
create or replace function public.kariv_escrow_bank_instructions(p_store_id uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select concat_ws(E'\n', 'Kontoinhaber: ' || btrim(d.beneficiary_name), 'IBAN: ' || d.iban,
    case when nullif(btrim(d.bic), '') is not null then 'BIC: ' || btrim(d.bic) end, 'Bank: ' || btrim(d.bank_name))
  from public.store_payment_destinations d
  where p_store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid and d.store_id = p_store_id and d.purchase_route = 'escrow'
    and d.verified_at is not null and regexp_replace(lower(d.beneficiary_name), '[[:space:].,]+', '', 'g') = 'karivglamoursro'
    and nullif(btrim(d.bank_name),'') is not null
    and case when d.iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' then
      (select mod(string_agg(case when digit between 'A' and 'Z' then (ascii(digit)-55)::text else digit end, '' order by n)::numeric,97) = 1
       from regexp_split_to_table(substr(d.iban,5) || left(d.iban,4), '') with ordinality as chars(digit,n)) else false end;
$$;

create or replace function public.kariv_escrow_checkout_ready_dealers(p_store_id uuid)
returns table(dealer_user_id text, policy_revision bigint)
language sql stable security definer set search_path = '' as $$
  select v.dealer_id, 1::bigint from kariv_publication_private.verified_dealers() v
  where public.kariv_escrow_bank_instructions(p_store_id) is not null
    and not exists(select 1 from public.dealer_commerce_profiles p where p.store_id=p_store_id
      and p.dealer_user_id=v.dealer_id and (p.escrow_enabled is false or p.compliance_status is distinct from 'clear'
      or p.refund_status is distinct from 'clear'))
    and not exists(select 1 from public.disputes d join public.orders o on o.id=d.order_id
      where o.store_id=p_store_id and o.dealer_user_id=v.dealer_id and d.status in ('open','under_review'));
$$;

create or replace function public.reserve_kariv_escrow_order(
  p_store_id uuid, p_product_id uuid, p_buyer_user_id text, p_dealer_user_id text,
  p_idempotency_key text, p_line_item jsonb, p_policy jsonb,
  p_source_value_eur numeric, p_shipping_address jsonb, p_product_updated_at timestamptz,
  p_billing_address jsonb, p_email text, p_guest_network text
) returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  watch public.products%rowtype;
  seller text;
  alternate_seller text;
  order_id uuid;
  price numeric;
  currency_code text;
  payout text;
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
  if p_email is null or length(p_email) > 254 or p_email !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
    or jsonb_typeof(p_billing_address) is distinct from 'object' then raise exception 'Invalid checkout contact.'; end if;
  -- Guest capabilities are per-order; rate-limit across them before stock moves.
  if left(p_buyer_user_id, 6) = 'guest_' then
    if p_buyer_user_id !~ '^guest_[0-9a-f]{64}$' or (p_guest_network is not null and p_guest_network !~ '^[0-9a-f]{64}$') then
      raise exception 'Invalid guest principal.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('kariv:guest-email:' || lower(btrim(p_email)), 0));
    if p_guest_network is not null then
      perform pg_advisory_xact_lock(hashtextextended('kariv:guest-network:' || p_guest_network, 0));
    end if;
    if (select count(*) from public.kariv_checkout_contacts c where c.store_id = p_store_id and c.is_guest
      and c.email = lower(btrim(p_email)) and c.created_at > now() - interval '24 hours') >= 3
      or (p_guest_network is not null and (select count(*) from public.kariv_checkout_contacts c where c.store_id = p_store_id
      and c.guest_network = p_guest_network and c.created_at > now() - interval '1 hour') >= 8) then
      raise exception using errcode = 'K0003', message = 'Guest reservation limit reached.';
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':buyer-reservations:' || p_buyer_user_id, 0));
  if (select count(*) from public.orders o where o.store_id=p_store_id and o.buyer_user_id=p_buyer_user_id
    and o.inventory_reserved and o.purchase_status in ('awaiting_seller_confirmation','awaiting_payment')) >= 3 then
    raise exception using errcode = 'K0003', message = 'Unpaid reservation limit reached.';
  end if;
  perform 1 from public.store_payment_destinations d where d.store_id=p_store_id and d.purchase_route='escrow' for share;
  payout := public.kariv_escrow_bank_instructions(p_store_id);
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || p_dealer_user_id, 0));
  if payout is null or not exists (select 1 from public.kariv_escrow_checkout_ready_dealers(p_store_id) r
    where r.dealer_user_id = p_dealer_user_id) then
    raise exception using errcode = 'K0001', message = 'Protected checkout is unavailable.';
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
  currency_code := upper(btrim(watch.currency));
  if coalesce(seller, alternate_seller) is distinct from p_dealer_user_id
    or coalesce(alternate_seller, seller) is distinct from p_dealer_user_id
    or price is null or price <= 0 or p_source_value_eur is null or p_source_value_eur <= 0
    or p_source_value_eur is distinct from round(p_source_value_eur,2) or p_source_value_eur is distinct from (p_line_item->>'price')::numeric
    or (p_line_item->>'currency') is distinct from 'EUR' or p_product_id::text is distinct from (p_line_item->>'product_id')
    or currency_code is distinct from 'EUR' or price is distinct from p_source_value_eur or p_line_item ? 'conversion'
    or (p_line_item->>'quantity') is distinct from '1'
    or (p_policy->>'version') is distinct from '4'
    or (p_policy->>'purchase_route') is distinct from 'escrow'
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
  values (p_store_id, p_buyer_user_id, p_dealer_user_id, jsonb_build_array(p_line_item), p_source_value_eur, 'EUR',
    'bank_transfer', 'dealer_accepted', 'escrow', 'awaiting_payment', false,
    4, p_policy || jsonb_build_object('payment_recipient','Kariv Glamour s.r.o.','review_days',14,
      'insured_shipping_eur',0,'buyer_protection_fee_eur',0,'payment_method','bank_transfer'),
    'not_shipped', p_shipping_address, p_idempotency_key, true, now() + interval '24 hours')
  returning id into order_id;
  insert into public.order_purchase_policy_audits(order_id, store_id, product_id, dealer_user_id, source_value_eur, dealer_policy_revision, ordinary_marketplace)
    values (order_id, p_store_id, p_product_id, p_dealer_user_id, p_source_value_eur, 1, true);
  insert into public.kariv_checkout_contacts(order_id, store_id, email, billing_address, is_guest, guest_network)
    values (order_id, p_store_id, lower(btrim(p_email)), p_billing_address, left(p_buyer_user_id, 6) = 'guest_', p_guest_network);
  -- The legacy escrow status value denotes permission to pay. A dealer click is
  -- not required for a verified, in-stock v4 offer. Bank details stay private.
  insert into public.order_payment_instructions(order_id,store_id,dealer_user_id,instructions)
    values (order_id,p_store_id,p_dealer_user_id,payout);
  return order_id;
end;
$$;

create or replace function public.kariv_escrow_order_payable(p_store_id uuid, p_order_id uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.orders o join public.order_payment_instructions i on i.order_id=o.id and i.store_id=o.store_id
    join public.kariv_escrow_checkout_ready_dealers(p_store_id) r on r.dealer_user_id=o.dealer_user_id
    where o.store_id=p_store_id and o.id=p_order_id and o.purchase_policy_version=4 and o.purchase_route='escrow'
      and o.escrow_status='dealer_accepted' and o.purchase_status='awaiting_payment' and o.payment_reference is null
      and o.reservation_expires_at > now() and i.instructions = public.kariv_escrow_bank_instructions(p_store_id));
$$;

create or replace function public.submit_kariv_escrow_proof(p_store_id uuid,p_order_id uuid,p_buyer_user_id text,p_proof_key text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.orders o where o.store_id=p_store_id and o.id=p_order_id and o.buyer_user_id=p_buyer_user_id for update;
  if not found then raise exception 'Order not found.'; end if;
  perform 1 from public.store_payment_destinations d where d.store_id=p_store_id and d.purchase_route='escrow' for share;
  -- The displayed payment window may have elapsed while the buyer was making
  -- the transfer. Keep accepting evidence for a verified destination until staff
  -- reconcile the order; never release this watch on a timer.
  if not exists(select 1 from public.orders o join public.order_payment_instructions i on i.order_id=o.id and i.store_id=o.store_id
    where o.store_id=p_store_id and o.id=p_order_id and o.purchase_policy_version=4 and o.purchase_route='escrow'
      and i.instructions=public.kariv_escrow_bank_instructions(p_store_id)) then
    raise exception 'Contact Kariv to reconcile this transfer.';
  end if;
  return public.submit_kariv_payment_proof(p_store_id,p_order_id,p_buyer_user_id,p_proof_key);
end;
$$;

revoke all on function public.kariv_escrow_bank_instructions(uuid),
  public.kariv_escrow_checkout_ready_dealers(uuid),
  public.reserve_kariv_escrow_order(uuid,uuid,text,text,text,jsonb,jsonb,numeric,jsonb,timestamptz,jsonb,text,text),
  public.kariv_escrow_order_payable(uuid,uuid),
  public.submit_kariv_escrow_proof(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.kariv_escrow_bank_instructions(uuid),
  public.kariv_escrow_checkout_ready_dealers(uuid),
  public.reserve_kariv_escrow_order(uuid,uuid,text,text,text,jsonb,jsonb,numeric,jsonb,timestamptz,jsonb,text,text),
  public.kariv_escrow_order_payable(uuid,uuid),
  public.submit_kariv_escrow_proof(uuid,uuid,text,text) to service_role;
commit;
