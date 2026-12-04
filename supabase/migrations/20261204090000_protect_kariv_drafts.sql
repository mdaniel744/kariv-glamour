-- The storefront and ECOM use guarded service-role reads for private editing.
begin;
set local lock_timeout = '5s';

do $preflight$
begin
  if exists (
    select 1 from pg_catalog.pg_class
    where oid in ('public.products'::regclass, 'public.translations'::regclass)
      and not relrowsecurity
  ) then
    raise exception 'Enable and test platform RLS separately before applying Kariv draft protection.';
  end if;
end
$preflight$;

-- Dedicated, non-API schema. Callers can use the pre-bound policy expression;
-- they receive no USAGE on this schema and no SELECT on dealer applications.
create schema kariv_publication_private;
revoke all on schema kariv_publication_private from public, anon, authenticated;
create function kariv_publication_private.verified_dealers()
returns table(dealer_id text)
language sql stable security definer
set search_path = ''
set row_security = off
as $verified$
  with applications as (
    select a.dealer_user_id::text as dealer_id, a.status,
      regexp_replace(coalesce(a.company_name, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g') as company,
      dense_rank() over (partition by a.dealer_user_id order by a.created_at desc nulls first) as recency,
      bool_and(a.created_at is not null and isfinite(a.created_at)) over (partition by a.dealer_user_id) as valid_dates
    from public.dealer_applications a
    join public.stores s on s.id = a.store_id
    where a.store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
      and a.dealer_user_id::text <> '' and a.dealer_user_id::text !~ '[[:space:]]'
      and nullif(regexp_replace(s.owner_user_id, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '') <> a.dealer_user_id::text
  )
  select a.dealer_id from applications a where a.recency = 1 and a.valid_dates
  group by a.dealer_id
  having bool_and(a.status is not distinct from 'approved' and a.company <> '')
    and count(distinct a.company) = 1;
$verified$;
revoke all on function kariv_publication_private.verified_dealers() from public;
grant execute on function kariv_publication_private.verified_dealers() to anon, authenticated;

-- Some historical product schemas have just dealer_id. Bind available typed
-- columns when installing the policy to avoid serializing every entire row.
do $install$
declare
  first_id text := 'null::text';
  second_id text := 'null::text';
begin
  if exists (select 1 from pg_catalog.pg_attribute where attrelid = 'public.products'::regclass and attname = 'dealer_id' and not attisdropped) then
    first_id := 'dealer_id::text';
  end if;
  if exists (select 1 from pg_catalog.pg_attribute where attrelid = 'public.products'::regclass and attname = 'dealer_user_id' and not attisdropped) then
    second_id := 'dealer_user_id::text';
  end if;
  if first_id = 'null::text' and second_id = 'null::text' then raise exception 'Missing dealer assignment columns.'; end if;
  execute format($policy$
    create policy kariv_public_active_products on public.products
      as restrictive for select to anon, authenticated
      using (store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
        or (status = 'active' and (case
          when %1$s is null or %1$s ~ '^[[:space:]]*$' then %2$s
          when %2$s is null or %2$s ~ '^[[:space:]]*$' or %1$s = %2$s then %1$s
        end) in (select v.dealer_id from kariv_publication_private.verified_dealers() v)));
  $policy$, first_id, second_id);
end
$install$;

create policy kariv_public_product_translations on public.translations
  as restrictive for select to anon, authenticated
  using (store_id is distinct from '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
    or lower(btrim(entity_type::text)) not in ('product', 'products')
    or (lower(btrim(locale::text)) ~ '^de([-_]|$)' and exists (
      select 1 from public.products p
      where p.store_id = translations.store_id and p.id = case
        when translations.entity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then translations.entity_id::text::uuid end
    )));
commit;
