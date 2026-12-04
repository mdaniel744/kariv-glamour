-- Apply only when reverting this specific migration, with the previous
-- safe access policies verified on staging.
begin;
set local lock_timeout = '5s';
drop policy if exists kariv_public_product_translations on public.translations;
drop policy if exists kariv_public_active_products on public.products;
drop function if exists kariv_publication_private.verified_dealers();
drop schema if exists kariv_publication_private;
commit;
