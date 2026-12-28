-- A confirmed request can become a voluntary offer to pay. No existing order
-- changes during installation. Bank details stay in the private instruction table.
begin;
set local lock_timeout = '5s';

create unique index if not exists kariv_invoice_number_per_dealer
  on public.orders (dealer_user_id, lower(btrim(purchase_policy_snapshot #>> '{invoice,number}')))
  where store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    and purchase_policy_snapshot ->> 'origin' = 'availability_request'
    and purchase_policy_snapshot ? 'invoice';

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
    or sale.inventory_reserved is distinct from false or sale.reservation_expires_at is not null
    or sale.shipping_status is distinct from 'not_shipped' or sale.shipping_address->>'country' is distinct from 'DE'
    or sale.payment_reference is not null or sale.payment_method is distinct from 'bank_transfer'
    or sale.buyer_user_id is null or sale.dealer_user_id is null or sale.dealer_user_id = sale.buyer_user_id
    or sale.currency is distinct from 'EUR' or sale.total_amount is null or sale.total_amount <= 0
    or sale.total_amount <> round(sale.total_amount,2) or jsonb_typeof(sale.products) is distinct from 'array'
    then return false; end if;
  policy := sale.purchase_policy_snapshot;
  if policy->>'origin' is distinct from 'availability_request' or policy->>'version' is distinct from '4'
    or policy->>'purchase_route' is distinct from 'manual_review' or policy->>'seller_type' is distinct from 'dealer'
    or policy->>'dealer_id' is distinct from sale.dealer_user_id or policy->>'seller_name' is distinct from p_invoice->>'seller'
    or policy ? 'invoice' or policy->'payment_due' is distinct from 'false'::jsonb
    or exists (select 1 from unnest(array['confirmed_at','confirmed_by','confirmation_reference']) k
      where jsonb_typeof(policy->k) is distinct from 'string' or policy->>k !~ '[^[:space:]]')
    then return false; end if;
  if not isfinite((policy->>'confirmed_at')::timestamptz) or (policy->>'confirmed_at')::timestamptz > clock_timestamp()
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
  if (select count(*) from public.orders o where o.store_id=p_store_id and o.buyer_user_id=sale.buyer_user_id
    and o.inventory_reserved and o.purchase_status in ('awaiting_seller_confirmation','awaiting_payment')) >= 3
    then return false; end if;
  perform 1 from public.store_payment_destinations where store_id=p_store_id and purchase_route='escrow' for share;
  if not found then return false; end if;
  payout := public.kariv_escrow_bank_instructions(p_store_id);
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text || ':dealer-policy:' || sale.dealer_user_id, 0));
  if payout is null or not exists (select 1 from public.kariv_escrow_checkout_ready_dealers(p_store_id) r
      where r.dealer_user_id=sale.dealer_user_id)
    or exists (select 1 from public.orders o where o.store_id=p_store_id and o.dealer_user_id=sale.dealer_user_id
      and o.purchase_policy_snapshot->>'origin'='availability_request'
      and lower(btrim(o.purchase_policy_snapshot #>> '{invoice,number}'))=lower(p_invoice->>'number'))
    then return false; end if;
  select btrim(a.company_name) into company from public.dealer_applications a
    where a.store_id=p_store_id and a.dealer_user_id=sale.dealer_user_id order by a.created_at desc limit 1;
  if company is distinct from policy->>'seller_name' then return false; end if;

  select * into watch from public.products where store_id=p_store_id and id=(item->>'product_id')::uuid for update;
  if not found or watch.status is distinct from 'active' or coalesce(watch.stock_quantity,0)<1
    or watch.updated_at is distinct from p_product_updated_at or upper(btrim(watch.currency)) is distinct from 'EUR'
    then return false; end if;
  seller := nullif(btrim(to_jsonb(watch)->>'dealer_id'),'');
  alternate_seller := nullif(btrim(to_jsonb(watch)->>'dealer_user_id'),'');
  price := case when watch.sale_price>0 and watch.sale_price<watch.price then watch.sale_price else watch.price end;
  if coalesce(seller,alternate_seller) is distinct from sale.dealer_user_id
    or coalesce(alternate_seller,seller) is distinct from sale.dealer_user_id
    or price is distinct from sale.total_amount then return false; end if;

  -- Keep the product guard intact: reserve before activating the policy audit.
  issued := clock_timestamp();
  update public.products set stock_quantity=stock_quantity-1, updated_at=issued
    where id=watch.id and store_id=p_store_id;
  insert into public.order_purchase_policy_audits(order_id,store_id,product_id,dealer_user_id,source_value_eur,dealer_policy_revision,ordinary_marketplace)
    values (sale.id,p_store_id,watch.id,sale.dealer_user_id,price,1,true);
  insert into public.order_payment_instructions(order_id,store_id,dealer_user_id,instructions)
    values (sale.id,p_store_id,sale.dealer_user_id,payout);
  update public.orders set purchase_route='escrow', escrow_status='dealer_accepted', purchase_status='awaiting_payment',
    buyer_selected_protection=false, inventory_reserved=true, reservation_expires_at=issued+interval '24 hours', updated_at=issued,
    purchase_policy_snapshot=policy || jsonb_build_object(
      'purchase_route','escrow','payment_recipient','Kariv Glamour s.r.o.','review_days',14,
      'insured_shipping_eur',0,'buyer_protection_fee_eur',0,'payment_method','bank_transfer',
      'invoice',p_invoice || jsonb_build_object('issued_at',issued,'issued_by',p_admin_id))
    where id=sale.id and store_id=p_store_id;
  return true;
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return false;
end;
$$;

revoke all on function public.issue_kariv_dealer_invoice(uuid,uuid,text,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.issue_kariv_dealer_invoice(uuid,uuid,text,jsonb,timestamptz) to service_role;
commit;
