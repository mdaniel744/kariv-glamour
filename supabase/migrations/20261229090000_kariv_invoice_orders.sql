-- Bind a single verified dealer watch to each order. Creating an order never
-- authorizes collection. Existing requests and other tenants stay unchanged.
begin;
set local lock_timeout = '5s';

create or replace function public.kariv_invoice_checkout_ready_dealers(p_store_id uuid)
returns table(dealer_user_id text, policy_revision bigint)
language sql stable security definer set search_path = '' as $$
  select v.dealer_id, coalesce(p.policy_revision, 1::bigint)
  from kariv_publication_private.verified_dealers() v
  left join public.dealer_commerce_profiles p on p.store_id=p_store_id and p.dealer_user_id=v.dealer_id
  where p_store_id='7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    and (p.dealer_user_id is null or
       (p.escrow_enabled is not false and p.compliance_status='clear' and p.refund_status='clear'))
    and not exists (select 1 from public.disputes d join public.orders o on o.id=d.order_id
      where o.store_id=p_store_id and o.dealer_user_id=v.dealer_id and d.status in ('open','under_review'));
$$;

create or replace function public.reserve_kariv_invoice_order(
  p_store_id uuid, p_product_id uuid, p_buyer_user_id text, p_dealer_user_id text,
  p_idempotency_key text, p_line_item jsonb, p_policy jsonb,
  p_source_value_eur numeric, p_shipping_address jsonb, p_product_updated_at timestamptz,
  p_billing_address jsonb, p_email text, p_guest_network text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  watch public.products%rowtype;
  prior public.orders%rowtype;
  sale_id uuid;
  seller text;
  alternate_seller text;
  company text;
  revision bigint;
  price numeric;
  guest boolean := left(p_buyer_user_id,6)='guest_';
  email_key text := lower(btrim(p_email));
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid or p_product_id is null
    or nullif(btrim(p_buyer_user_id),'') is null or nullif(btrim(p_dealer_user_id),'') is null
    or p_buyer_user_id=p_dealer_user_id or nullif(btrim(p_idempotency_key),'') is null
    or length(p_idempotency_key)>150 then raise exception 'Invalid invoice order.'; end if;

  -- Serialize with the protected checkout. An old request can never be
  -- upgraded or returned as an order by replaying its idempotency key.
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':' || p_buyer_user_id || ':' || p_idempotency_key, 0));
  select * into prior from public.orders o where o.store_id=p_store_id
    and o.buyer_user_id=p_buyer_user_id and o.idempotency_key=p_idempotency_key;
  if found then
    if prior.purchase_policy_version is distinct from 4 or prior.purchase_policy_snapshot->>'origin' is distinct from 'invoice_order'
      or prior.products->0->>'product_id' is distinct from p_product_id::text
      or prior.dealer_user_id is distinct from p_dealer_user_id or prior.total_amount is distinct from p_source_value_eur
      then raise exception using errcode='K0002', message='The order reference is already in use.'; end if;
    return prior.id;
  end if;

  if email_key is null or length(email_key)>254 or email_key !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
    or p_shipping_address->>'country' is distinct from 'DE' or p_shipping_address->>'postalCode' !~ '^(?!00)[0-9]{5}$'
    or exists (select 1 from unnest(array['fullName','street','city','postalCode','country']) k
      where jsonb_typeof(p_shipping_address->k) is distinct from 'string' or p_shipping_address->>k !~ '[^[:space:]]'
        or jsonb_typeof(p_billing_address->k) is distinct from 'string' or p_billing_address->>k !~ '[^[:space:]]')
    then raise exception 'Invalid delivery address or contact.'; end if;

  if guest then
    if p_buyer_user_id !~ '^guest_[0-9a-f]{64}$' or (p_guest_network is not null and p_guest_network !~ '^[0-9a-f]{64}$')
      then raise exception 'Invalid guest principal.'; end if;
    perform pg_advisory_xact_lock(hashtextextended('kariv:guest-email:' || email_key, 0));
    if p_guest_network is not null then
      perform pg_advisory_xact_lock(hashtextextended('kariv:guest-network:' || p_guest_network, 0));
    end if;
    if (select count(*) from public.kariv_checkout_contacts c where c.store_id=p_store_id and c.is_guest
        and c.email=email_key and c.created_at>now()-interval '24 hours')>=3
      or (p_guest_network is not null and (select count(*) from public.kariv_checkout_contacts c where c.store_id=p_store_id
        and c.guest_network=p_guest_network and c.created_at>now()-interval '1 hour')>=8)
      then raise exception using errcode='K0003', message='Guest reservation limit reached.'; end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':buyer-reservations:' || p_buyer_user_id, 0));
  if (select count(*) from public.orders o where o.store_id=p_store_id and o.buyer_user_id=p_buyer_user_id
    and o.inventory_reserved and o.purchase_status in ('awaiting_seller_confirmation','awaiting_payment'))>=3
    then raise exception using errcode='K0003', message='Unpaid reservation limit reached.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || p_dealer_user_id, 0));
  select r.policy_revision into revision from public.kariv_invoice_checkout_ready_dealers(p_store_id) r
    where r.dealer_user_id=p_dealer_user_id;
  select btrim(a.company_name) into company from public.dealer_applications a
    where a.store_id=p_store_id and a.dealer_user_id=p_dealer_user_id order by a.created_at desc limit 1;
  if revision is null or company is null or p_policy->>'seller_name' is distinct from company
    or p_policy->>'seller_type' is distinct from 'dealer' or p_policy->>'dealer_id' is distinct from p_dealer_user_id
    or p_policy->>'version' is distinct from '4' or coalesce(p_policy->>'purchase_route','') not in ('invoice_order','manual_review')
    or (p_policy ? 'origin' and p_policy->>'origin' is distinct from 'invoice_order')
    then raise exception using errcode='K0001', message='Dealer checkout unavailable.'; end if;

  select * into watch from public.products where store_id=p_store_id and id=p_product_id for update;
  seller := nullif(btrim(to_jsonb(watch)->>'dealer_id'),'');
  alternate_seller := nullif(btrim(to_jsonb(watch)->>'dealer_user_id'),'');
  price := case when watch.sale_price>0 and watch.sale_price<watch.price then watch.sale_price else watch.price end;
  if watch.status is distinct from 'active' or coalesce(watch.stock_quantity,0)<1 or p_product_updated_at is null
    or watch.updated_at is distinct from p_product_updated_at or upper(btrim(watch.currency)) is distinct from 'EUR'
    or coalesce(seller,alternate_seller) is distinct from p_dealer_user_id
    or coalesce(alternate_seller,seller) is distinct from p_dealer_user_id
    or price is null or price<=0 or price<>round(price,2) or price is distinct from p_source_value_eur
    or p_line_item->>'product_id' is distinct from p_product_id::text or p_line_item->'quantity' is distinct from '1'::jsonb
    or p_line_item->>'currency' is distinct from 'EUR' or p_line_item ? 'conversion'
    or p_line_item->'price' is distinct from to_jsonb(price) or p_line_item->'vat_rate' is distinct from '19'::jsonb
    or p_line_item->'net_amount' is distinct from to_jsonb(round(price/1.19,2))
    or p_line_item->'vat_amount' is distinct from to_jsonb(price-round(price/1.19,2))
    then raise exception using errcode='K0002', message='The listing has changed.'; end if;

  -- The active-order trigger protects the product once its audit exists.
  -- The payment deadline starts only when an authorized invoice is issued.
  update public.products set stock_quantity=stock_quantity-1, updated_at=clock_timestamp()
    where store_id=p_store_id and id=p_product_id;
  insert into public.orders(store_id,buyer_user_id,dealer_user_id,products,total_amount,currency,
    payment_method,escrow_status,purchase_route,purchase_status,buyer_selected_protection,
    purchase_policy_version,purchase_policy_snapshot,shipping_status,shipping_address,
    idempotency_key,inventory_reserved,reservation_expires_at)
  values (p_store_id,p_buyer_user_id,p_dealer_user_id,jsonb_build_array(p_line_item),price,'EUR',
    'bank_transfer','pending_review','manual_review','awaiting_seller_confirmation',false,
    4,jsonb_build_object('version',4,'origin','invoice_order','seller_type','dealer','dealer_id',p_dealer_user_id,
      'seller_name',company,'purchase_route','manual_review','payment_due',false,'payment_method','bank_transfer',
      'buyer_selected_protection',false,'evaluated_at',clock_timestamp()),
    'not_shipped',p_shipping_address,p_idempotency_key,true,null) returning id into sale_id;
  insert into public.order_purchase_policy_audits(order_id,store_id,product_id,dealer_user_id,source_value_eur,dealer_policy_revision,ordinary_marketplace)
    values (sale_id,p_store_id,p_product_id,p_dealer_user_id,price,revision,true);
  insert into public.kariv_checkout_contacts(order_id,store_id,email,billing_address,is_guest,guest_network)
    values (sale_id,p_store_id,email_key,p_billing_address,guest,case when guest then p_guest_network end);
  return sale_id;
end;
$$;

-- Only the service action can assert Clerk admin status. Buyer and dealer
-- identities are additionally checked under the same lock as invoice issuance.
create or replace function public.cancel_kariv_invoice_order(
  p_store_id uuid, p_order_id uuid, p_actor_id text, p_role text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  sale public.orders%rowtype;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or nullif(btrim(p_actor_id),'') is null or coalesce(p_role,'') not in ('buyer','dealer','admin') then return false; end if;
  select * into sale from public.orders where store_id=p_store_id and id=p_order_id for update;
  if not found or sale.purchase_policy_version is distinct from 4 or sale.purchase_route is distinct from 'manual_review'
    or sale.purchase_policy_snapshot->>'origin' is distinct from 'invoice_order' or sale.purchase_policy_snapshot ? 'invoice'
    or sale.purchase_policy_snapshot->'payment_due' is distinct from 'false'::jsonb
    or sale.inventory_reserved is not true or sale.escrow_status is distinct from 'pending_review'
    or sale.purchase_status is distinct from 'awaiting_seller_confirmation' or sale.payment_reference is not null
    or (p_role='buyer' and sale.buyer_user_id is distinct from p_actor_id)
    or (p_role='dealer' and sale.dealer_user_id is distinct from p_actor_id)
    or exists (select 1 from public.order_payment_instructions where order_id=sale.id)
    or not exists (select 1 from public.order_purchase_policy_audits a where a.store_id=p_store_id
      and a.order_id=sale.id and a.product_id::text=sale.products->0->>'product_id' and a.dealer_user_id=sale.dealer_user_id)
    then return false; end if;
  if public.cancel_kariv_order_before_payment(p_store_id,p_order_id) is not true then return false; end if;
  update public.orders set purchase_policy_snapshot=purchase_policy_snapshot ||
    jsonb_build_object('cancelled_by',p_actor_id,'cancelled_role',p_role,'cancelled_at',clock_timestamp())
    where id=p_order_id and store_id=p_store_id;
  return true;
end;
$$;

-- Also supports confirmed legacy requests where no inventory was yet held.
create or replace function public.issue_kariv_dealer_invoice(
  p_store_id uuid, p_order_id uuid, p_admin_id text, p_invoice jsonb, p_product_updated_at timestamptz
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  sale public.orders%rowtype;
  contact public.kariv_checkout_contacts%rowtype;
  watch public.products%rowtype;
  policy jsonb;
  item jsonb;
  company text;
  seller text;
  alternate_seller text;
  price numeric;
  payout text;
  issued timestamptz;
  reserved boolean;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or p_admin_id is null or p_admin_id !~ '[^[:space:]]' or p_product_updated_at is null
    or jsonb_typeof(p_invoice) is distinct from 'object' then return false; end if;
  if p_invoice->'authorized' is distinct from 'true'::jsonb
    or p_invoice - array['number','seller','address','tax_id','delivery','mandate','authorized'] <> '{}'::jsonb
    or exists (select 1 from unnest(array['number','seller','address','tax_id','delivery','mandate']) k
      where jsonb_typeof(p_invoice->k) is distinct from 'string' or p_invoice->>k !~ '[^[:space:]]'
        or length(p_invoice->>k) > 1024)
    or p_invoice->>'number' ~ '[[:cntrl:]]' or p_invoice->>'number' <> btrim(p_invoice->>'number')
    then return false; end if;

  select * into sale from public.orders where store_id=p_store_id and id=p_order_id for update;
  if not found or sale.purchase_policy_version is distinct from 4
    or sale.purchase_route is distinct from 'manual_review' or sale.escrow_status is distinct from 'pending_review'
    or sale.purchase_status is distinct from 'awaiting_seller_confirmation'
    or sale.reservation_expires_at is not null
    or sale.shipping_status is distinct from 'not_shipped' or sale.shipping_address->>'country' is distinct from 'DE'
    or sale.payment_reference is not null or sale.payment_method is distinct from 'bank_transfer'
    or sale.buyer_user_id is null or sale.dealer_user_id is null or sale.dealer_user_id = sale.buyer_user_id
    or sale.currency is distinct from 'EUR' or sale.total_amount is null or sale.total_amount <= 0
    or sale.total_amount <> round(sale.total_amount,2) or jsonb_typeof(sale.products) is distinct from 'array'
    then return false; end if;
  policy := sale.purchase_policy_snapshot;
  reserved := policy->>'origin'='invoice_order';
  if coalesce(policy->>'origin','') not in ('availability_request','invoice_order')
    or sale.inventory_reserved is distinct from reserved or policy->>'version' is distinct from '4'
    or policy->>'purchase_route' is distinct from 'manual_review' or policy->>'seller_type' is distinct from 'dealer'
    or policy->>'dealer_id' is distinct from sale.dealer_user_id or policy->>'seller_name' is distinct from p_invoice->>'seller'
    or policy ? 'invoice' or policy->'payment_due' is distinct from 'false'::jsonb
    or exists (select 1 from public.order_payment_instructions where order_id=sale.id)
    then return false; end if;
  if not reserved and (
      exists (select 1 from unnest(array['confirmed_at','confirmed_by','confirmation_reference']) k
        where jsonb_typeof(policy->k) is distinct from 'string' or policy->>k !~ '[^[:space:]]')
      or not isfinite((policy->>'confirmed_at')::timestamptz) or (policy->>'confirmed_at')::timestamptz > clock_timestamp())
    then return false; end if;

  select * into contact from public.kariv_checkout_contacts
    where store_id=p_store_id and order_id=p_order_id for share;
  if not found or contact.is_guest is distinct from (left(sale.buyer_user_id,6)='guest_')
    or contact.email !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
    or exists (select 1 from unnest(array['fullName','street','city','postalCode','country']) k
      where coalesce(contact.billing_address->>k,'') !~ '[^[:space:]]'
        or coalesce(sale.shipping_address->>k,'') !~ '[^[:space:]]')
    then return false; end if;

  item := sale.products->0;
  if jsonb_array_length(sale.products) <> 1 or item->>'quantity' is distinct from '1'
    or item->>'currency' is distinct from 'EUR' or item ? 'conversion'
    or item->'price' is distinct from to_jsonb(sale.total_amount)
    or item->'vat_rate' is distinct from '19'::jsonb
    or item->'net_amount' is distinct from to_jsonb(round(sale.total_amount/1.19,2))
    or item->'vat_amount' is distinct from to_jsonb(sale.total_amount - round(sale.total_amount/1.19,2))
    then return false; end if;

  -- Same lock order and active reservation limit as reserve_kariv_escrow_order.
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':buyer-reservations:' || sale.buyer_user_id, 0));
  if not reserved and (select count(*) from public.orders o where o.store_id=p_store_id and o.buyer_user_id=sale.buyer_user_id
    and o.inventory_reserved and o.purchase_status in ('awaiting_seller_confirmation','awaiting_payment')) >= 3
    then return false; end if;
  perform 1 from public.store_payment_destinations where store_id=p_store_id and purchase_route='escrow' for share;
  if not found then return false; end if;
  payout := public.kariv_escrow_bank_instructions(p_store_id);
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || sale.dealer_user_id, 0));
  -- This lock also serializes same-dealer invoice numbers across both origins.
  if payout is null or not exists (select 1 from public.kariv_escrow_checkout_ready_dealers(p_store_id) r
      where r.dealer_user_id=sale.dealer_user_id)
    or exists (select 1 from public.orders o where o.store_id=p_store_id and o.dealer_user_id=sale.dealer_user_id
      and o.purchase_policy_snapshot->>'origin' in ('availability_request','invoice_order')
      and lower(btrim(o.purchase_policy_snapshot #>> '{invoice,number}'))=lower(p_invoice->>'number'))
    then return false; end if;
  select btrim(a.company_name) into company from public.dealer_applications a
    where a.store_id=p_store_id and a.dealer_user_id=sale.dealer_user_id order by a.created_at desc limit 1;
  if company is distinct from policy->>'seller_name' then return false; end if;

  select * into watch from public.products where store_id=p_store_id and id=(item->>'product_id')::uuid for update;
  if not found or watch.status is distinct from 'active' or (not reserved and coalesce(watch.stock_quantity,0)<1)
    or watch.updated_at is distinct from p_product_updated_at or upper(btrim(watch.currency)) is distinct from 'EUR'
    then return false; end if;
  seller := nullif(btrim(to_jsonb(watch)->>'dealer_id'),'');
  alternate_seller := nullif(btrim(to_jsonb(watch)->>'dealer_user_id'),'');
  price := case when watch.sale_price>0 and watch.sale_price<watch.price then watch.sale_price else watch.price end;
  if coalesce(seller,alternate_seller) is distinct from sale.dealer_user_id
    or coalesce(alternate_seller,seller) is distinct from sale.dealer_user_id
    or price is distinct from sale.total_amount then return false; end if;

  issued := clock_timestamp();
  if reserved then
    -- Verify the existing stock allocation. No second decrement on invoicing.
    perform 1 from public.order_purchase_policy_audits a where a.store_id=p_store_id and a.order_id=sale.id
      and a.product_id=watch.id and a.dealer_user_id=sale.dealer_user_id and a.source_value_eur=price
      and a.ordinary_marketplace for share;
    if not found then return false; end if;
  else
    update public.products set stock_quantity=stock_quantity-1, updated_at=issued
      where id=watch.id and store_id=p_store_id;
    insert into public.order_purchase_policy_audits(order_id,store_id,product_id,dealer_user_id,source_value_eur,dealer_policy_revision,ordinary_marketplace)
      values (sale.id,p_store_id,watch.id,sale.dealer_user_id,price,1,true);
  end if;
  insert into public.order_payment_instructions(order_id,store_id,dealer_user_id,instructions)
    values (sale.id,p_store_id,sale.dealer_user_id,payout);
  update public.orders set purchase_route='escrow', escrow_status='dealer_accepted', purchase_status='awaiting_payment',
    buyer_selected_protection=false, inventory_reserved=true, reservation_expires_at=issued+interval '24 hours', updated_at=issued,
    purchase_policy_snapshot=policy || jsonb_build_object(
      'purchase_route','escrow','payment_due',reserved,'payment_recipient','Kariv Glamour s.r.o.','review_days',14,
      'insured_shipping_eur',0,'buyer_protection_fee_eur',0,'payment_method','bank_transfer',
      'invoice',p_invoice || jsonb_build_object('issued_at',issued,'issued_by',p_admin_id))
    where id=sale.id and store_id=p_store_id;
  return true;
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return false;
end;
$$;

revoke all on function public.kariv_invoice_checkout_ready_dealers(uuid),
  public.reserve_kariv_invoice_order(uuid,uuid,text,text,text,jsonb,jsonb,numeric,jsonb,timestamptz,jsonb,text,text),
  public.cancel_kariv_invoice_order(uuid,uuid,text,text),
  public.issue_kariv_dealer_invoice(uuid,uuid,text,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.kariv_invoice_checkout_ready_dealers(uuid),
  public.reserve_kariv_invoice_order(uuid,uuid,text,text,text,jsonb,jsonb,numeric,jsonb,timestamptz,jsonb,text,text),
  public.cancel_kariv_invoice_order(uuid,uuid,text,text),
  public.issue_kariv_dealer_invoice(uuid,uuid,text,jsonb,timestamptz) to service_role;
commit;
