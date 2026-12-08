begin;
set local lock_timeout = '5s';

alter table public.orders add column if not exists kariv_dispatched_at timestamptz,
  add column if not exists buyer_inspection_accepted_at timestamptz;

-- Bank and carrier evidence is private. Buyers see only the recorded delivery
-- and the timestamp of their own explicit acceptance.
create table if not exists public.kariv_escrow_evidence (
  order_id uuid primary key references public.orders(id) on delete restrict,
  bank_check text not null check (bank_check in ('payment_received','no_transfer_received')),
  bank_reference text not null check (length(trim(bank_reference)) between 3 and 250),
  bank_checked_by text not null,
  bank_checked_at timestamptz not null default now(),
  delivery_reference text,
  delivery_recorded_by text,
  delivered_at timestamptz,
  buyer_accepted_at timestamptz
);
alter table public.kariv_escrow_evidence enable row level security;
revoke all on public.kariv_escrow_evidence from public, anon, authenticated, service_role;
grant select on public.kariv_escrow_evidence to service_role;

create or replace function public.record_kariv_escrow_deposit(
  p_store_id uuid, p_order_id uuid, p_recorded_by text, p_reference text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare sale public.orders%rowtype;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or nullif(trim(p_recorded_by),'') is null or length(trim(coalesce(p_reference,''))) not between 3 and 250
  then return false; end if;
  select * into sale from public.orders where id=p_order_id and store_id=p_store_id for update;
  if not found or sale.purchase_policy_version is distinct from 4 or sale.purchase_route is distinct from 'escrow'
    or sale.escrow_status is distinct from 'dealer_accepted' or sale.purchase_status is distinct from 'awaiting_payment'
    or sale.payment_method is distinct from 'bank_transfer'
  then return false; end if;
  insert into public.kariv_escrow_evidence(order_id, bank_check, bank_reference, bank_checked_by)
    values (sale.id,'payment_received',trim(p_reference),p_recorded_by);
  update public.orders set escrow_status='funds_secured', purchase_status='paid', inventory_reserved=false,
    reservation_expires_at=null, payment_review_deadline=null, updated_at=now() where id=sale.id;
  return true;
end;
$$;

create or replace function public.release_kariv_unpaid_escrow_reservation(
  p_store_id uuid, p_order_id uuid, p_recorded_by text, p_reference text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare sale public.orders%rowtype; seller text;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or nullif(trim(p_recorded_by),'') is null or length(trim(coalesce(p_reference,''))) not between 3 and 250
  then return false; end if;
  select dealer_user_id into seller from public.orders where id=p_order_id and store_id=p_store_id;
  if seller is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text||':dealer-policy:'||seller,0));
  select * into sale from public.orders where id=p_order_id and store_id=p_store_id for update;
  if not found or sale.purchase_policy_version is distinct from 4 or sale.purchase_route is distinct from 'escrow'
    or sale.escrow_status is distinct from 'dealer_accepted' or sale.purchase_status is distinct from 'awaiting_payment'
    or sale.inventory_reserved is not true or sale.reservation_expires_at is null or sale.reservation_expires_at > now()
    or sale.payment_reference is not null then return false; end if;
  insert into public.kariv_escrow_evidence(order_id,bank_check,bank_reference,bank_checked_by)
    values(sale.id,'no_transfer_received',trim(p_reference),p_recorded_by);
  if public.cancel_kariv_order_before_payment(p_store_id,p_order_id) is not true then
    raise exception 'Unable to release this reconciled unpaid reservation.';
  end if;
  return true;
end;
$$;

create or replace function public.record_kariv_escrow_delivery(
  p_store_id uuid, p_order_id uuid, p_recorded_by text, p_reference text, p_delivered_at timestamptz
) returns boolean language plpgsql security definer set search_path = '' as $$
declare sale public.orders%rowtype;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or nullif(trim(p_recorded_by),'') is null or length(trim(coalesce(p_reference,''))) not between 3 and 250
    or p_delivered_at is null or p_delivered_at > now()
  then return false; end if;
  select * into sale from public.orders where id=p_order_id and store_id=p_store_id for update;
  if not found or sale.purchase_policy_version is distinct from 4 or sale.purchase_route is distinct from 'escrow'
    or sale.escrow_status is distinct from 'shipped' or sale.kariv_dispatched_at is null
    or p_delivered_at < sale.kariv_dispatched_at or nullif(trim(sale.tracking_number),'') is null
  then return false; end if;
  update public.kariv_escrow_evidence set delivery_reference=trim(p_reference), delivery_recorded_by=p_recorded_by,
    delivered_at=p_delivered_at where order_id=sale.id and delivered_at is null;
  if not found then return false; end if;
  update public.orders set escrow_status='verified', purchase_status='delivered', shipping_status='delivered',
    delivery_confirmed_at=p_delivered_at, updated_at=now() where id=sale.id;
  return true;
end;
$$;

create or replace function public.confirm_kariv_buyer_inspection(p_store_id uuid,p_order_id uuid,p_buyer_user_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare sale public.orders%rowtype;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then return false; end if;
  select * into sale from public.orders where id=p_order_id and store_id=p_store_id and buyer_user_id=p_buyer_user_id for update;
  if not found or sale.purchase_policy_version is distinct from 4 or sale.purchase_route is distinct from 'escrow'
    or sale.escrow_status is null or sale.escrow_status not in ('shipped','verified')
    or sale.kariv_dispatched_at is null
    or exists(select 1 from public.disputes where order_id=sale.id and status in ('open','under_review'))
  then return false; end if;
  update public.kariv_escrow_evidence set buyer_accepted_at=coalesce(buyer_accepted_at,now()) where order_id=sale.id;
  if not found then return false; end if;
  update public.orders set buyer_inspection_accepted_at=coalesce(buyer_inspection_accepted_at,now()),
    escrow_status='verified', purchase_status='delivered', shipping_status='delivered',
    delivery_confirmed_at=coalesce(delivery_confirmed_at,now()), updated_at=now() where id=sale.id;
  return true;
end;
$$;

-- Guard all writers, including an older admin client during a rolling deploy.
-- The scheduled job cannot initiate bank transfers or manufacture a payout.
create or replace function public.guard_kariv_escrow_transition()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.buyer_inspection_accepted_at is distinct from old.buyer_inspection_accepted_at and
    (old.buyer_inspection_accepted_at is not null or not exists(select 1 from public.kariv_escrow_evidence
      where order_id=old.id and buyer_accepted_at=new.buyer_inspection_accepted_at))
  then raise exception 'Buyer inspection requires an authenticated order confirmation.'; end if;
  if new.delivery_confirmed_at is distinct from old.delivery_confirmed_at and
    (old.delivery_confirmed_at is not null or not exists(select 1 from public.kariv_escrow_evidence where order_id=old.id
      and (delivered_at=new.delivery_confirmed_at or buyer_accepted_at=new.delivery_confirmed_at)))
  then raise exception 'The confirmed delivery date requires original delivery evidence.'; end if;
  if new.kariv_dispatched_at is distinct from old.kariv_dispatched_at then raise exception 'The dispatch time is recorded when the order ships.'; end if;
  if old.escrow_status is not distinct from new.escrow_status then return new; end if;
  case new.escrow_status
    when 'funds_secured' then
      if old.escrow_status is distinct from 'dealer_accepted' or not exists(select 1 from public.kariv_escrow_evidence where order_id=old.id and bank_check='payment_received')
      then raise exception 'Reconcile the incoming payment to the Kariv account first.'; end if;
    when 'cancelled' then
      if old.escrow_status='dealer_accepted' and not exists(select 1 from public.kariv_escrow_evidence where order_id=old.id and bank_check='no_transfer_received')
        and not exists(select 1 from public.order_financial_events where order_id=old.id and event_type='protected_refund_completed')
      then raise exception 'Check the receiving account before releasing an unpaid reservation.'; end if;
    when 'shipped' then
      if old.escrow_status is distinct from 'funds_secured' or length(trim(coalesce(new.tracking_number,''))) < 3
      then raise exception 'Secured funds and carrier tracking are required before dispatch.'; end if;
      new.kariv_dispatched_at := now();
    when 'verified' then
      if old.escrow_status is distinct from 'shipped' or new.delivery_confirmed_at is null
        or (new.buyer_inspection_accepted_at is null and not exists(select 1 from public.kariv_escrow_evidence
          where order_id=old.id and delivered_at=new.delivery_confirmed_at))
      then raise exception 'Record carrier evidence or buyer receipt before starting inspection.'; end if;
    when 'funds_released' then
      if old.escrow_status is distinct from 'verified' or old.delivery_confirmed_at is null
        or not exists(select 1 from public.kariv_escrow_evidence where order_id=old.id
          and (delivered_at=old.delivery_confirmed_at or buyer_accepted_at=old.delivery_confirmed_at))
        or (old.buyer_inspection_accepted_at is null and now()<old.delivery_confirmed_at+interval '336 hours')
        or exists(select 1 from public.disputes where order_id=old.id and status in ('open','under_review'))
        or not exists(select 1 from public.order_financial_events where order_id=old.id and event_type='protected_payout_completed')
      then raise exception 'Inspection, case review and a recorded payout are required.'; end if;
    else null;
  end case;
  return new;
end;
$$;
drop trigger if exists kariv_verified_escrow_transition on public.orders;
create trigger kariv_verified_escrow_transition before update of escrow_status,buyer_inspection_accepted_at,delivery_confirmed_at,kariv_dispatched_at on public.orders for each row
  when (old.store_id='7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid and old.purchase_policy_version=4 and old.purchase_route='escrow')
  execute function public.guard_kariv_escrow_transition();

create or replace function public.open_kariv_order_dispute(
  p_store_id uuid, p_order_id uuid, p_buyer_user_id text, p_reason text, p_description text
) returns uuid language plpgsql security definer set search_path='' as $$
declare sale public.orders%rowtype; case_id uuid; seller text; protected_review boolean;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then raise exception 'Invalid store.'; end if;
  select dealer_user_id into seller from public.orders where id=p_order_id and store_id=p_store_id and buyer_user_id=p_buyer_user_id;
  if seller is not null then perform pg_advisory_xact_lock(hashtextextended(p_store_id::text||':dealer-policy:'||seller,0)); end if;
  select * into sale from public.orders where id=p_order_id and store_id=p_store_id and buyer_user_id=p_buyer_user_id for update;
  if not found then raise exception 'Order not found.'; end if;
  protected_review := coalesce(sale.purchase_policy_version=4 and sale.purchase_route='escrow',false);
  if protected_review and sale.buyer_inspection_accepted_at is not null then raise exception 'Inspection already accepted. Contact Kariv for further assistance.'; end if;
  if protected_review and sale.escrow_status in ('funds_secured','shipped') then
    null; -- For example, a buyer who never received the watch can report it.
  elsif sale.escrow_status is distinct from 'verified' or sale.delivery_confirmed_at is null
    or now()>=sale.delivery_confirmed_at+interval '336 hours' then raise exception 'Outside the order inspection period.';
  end if;
  if exists(select 1 from public.disputes where order_id=sale.id and status in ('open','under_review'))
  then raise exception 'An issue is already open for this order.'; end if;
  insert into public.disputes(order_id,opened_by,reason,description,status)
    values (sale.id,p_buyer_user_id,p_reason,p_description,'open') returning id into case_id;
  return case_id;
end;
$$;

create or replace function public.complete_kariv_order_after_review(
  p_store_id uuid, p_order_id uuid, p_financial_reference text, p_recorded_by text
) returns boolean language plpgsql security definer set search_path='' as $$
declare sale public.orders%rowtype; accepted boolean;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid then return false; end if;
  select * into sale from public.orders where id=p_order_id and store_id=p_store_id for update;
  if not found or sale.escrow_status is distinct from 'verified' or sale.delivery_confirmed_at is null then return false; end if;
  accepted := coalesce(sale.purchase_policy_version=4 and sale.purchase_route='escrow' and sale.buyer_inspection_accepted_at is not null,false);
  if (not accepted and now()<sale.delivery_confirmed_at+interval '336 hours')
    or exists(select 1 from public.disputes where order_id=sale.id and status in ('open','under_review'))
  then return false; end if;
  if sale.purchase_route='escrow' then
    if length(trim(coalesce(p_financial_reference,''))) not between 3 and 250 or nullif(trim(p_recorded_by),'') is null
    then raise exception 'Enter the completed payout reference and administrator.'; end if;
    insert into public.order_financial_events(store_id,order_id,event_type,purchase_route,amount,currency,external_reference,recorded_by,notes)
      values (p_store_id,sale.id,'protected_payout_completed','escrow',sale.total_amount,sale.currency,trim(p_financial_reference),p_recorded_by,
        case when accepted then 'Buyer explicitly accepted receipt, description and authenticity.' else 'Inspection period completed.' end);
  end if;
  update public.orders set escrow_status='funds_released',purchase_status='completed',shipping_status='delivered',updated_at=now() where id=sale.id;
  return true;
end;
$$;

-- Resolve a new protected case separately from any payout. Dismissing a
-- non-delivery claim before delivery cannot create a fictional delivery.
create or replace function public.review_kariv_protected_case(
  p_store_id uuid,p_dispute_id uuid,p_outcome text,p_financial_reference text,p_mediator_notes text,p_resolved_by text
) returns boolean language plpgsql security definer set search_path='' as $$
declare sale public.orders%rowtype; seller text; target uuid;
begin
  if p_store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid or nullif(trim(p_resolved_by),'') is null
    or length(trim(coalesce(p_mediator_notes,''))) not between 5 and 2000
    or p_outcome is null or p_outcome not in ('refund','resume_inspection') then return false; end if;
  select o.id,o.dealer_user_id into target,seller from public.orders o join public.disputes d on d.order_id=o.id
    where d.id=p_dispute_id and o.store_id=p_store_id and o.purchase_route='escrow' and o.purchase_policy_version=4;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store_id::text||':dealer-policy:'||seller,0));
  select * into strict sale from public.orders where id=target and store_id=p_store_id for update;
  perform 1 from public.disputes where id=p_dispute_id and order_id=target and status in ('open','under_review') for update;
  if not found or sale.escrow_status not in ('funds_secured','shipped','verified') then return false; end if;
  if p_outcome='refund' then
    if length(trim(coalesce(p_financial_reference,''))) not between 3 and 250 then return false; end if;
    insert into public.order_financial_events(store_id,order_id,dispute_id,event_type,purchase_route,amount,currency,external_reference,recorded_by,notes)
      values(p_store_id,target,p_dispute_id,'protected_refund_completed','escrow',sale.total_amount,sale.currency,trim(p_financial_reference),p_resolved_by,p_mediator_notes);
    update public.orders set escrow_status='cancelled',purchase_status='cancelled',updated_at=now() where id=target;
  end if;
  update public.disputes set status=case when p_outcome='refund' then 'resolved_buyer' else 'resolved_dealer' end,
    mediator_notes=p_mediator_notes,resolved_by=p_resolved_by,resolved_at=now() where id=p_dispute_id;
  return true;
end;
$$;

revoke all on function public.guard_kariv_escrow_transition() from public,anon,authenticated;
revoke all on function public.record_kariv_escrow_deposit(uuid,uuid,text,text),public.record_kariv_escrow_delivery(uuid,uuid,text,text,timestamptz),
  public.confirm_kariv_buyer_inspection(uuid,uuid,text),public.open_kariv_order_dispute(uuid,uuid,text,text,text),
  public.complete_kariv_order_after_review(uuid,uuid,text,text),public.review_kariv_protected_case(uuid,uuid,text,text,text,text),
  public.release_kariv_unpaid_escrow_reservation(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.record_kariv_escrow_deposit(uuid,uuid,text,text),public.record_kariv_escrow_delivery(uuid,uuid,text,text,timestamptz),
  public.confirm_kariv_buyer_inspection(uuid,uuid,text),public.open_kariv_order_dispute(uuid,uuid,text,text,text),
  public.complete_kariv_order_after_review(uuid,uuid,text,text),public.review_kariv_protected_case(uuid,uuid,text,text,text,text),
  public.release_kariv_unpaid_escrow_reservation(uuid,uuid,text,text) to service_role;
commit;
