-- Correct four Kariv offers imported under Audemars Piguet / Code 11.59.
-- f394d4f5-2b5c-4fb1-bb82-98368945f898 is excluded: the dealer title
-- identifies a Breitling B31 40 while the description and reference identify a Heritage II 46.
with reviewed (product_id, title, slug, reference_number, brand_name, brand_id, collection_name, collection_id) as (
  values
    -- Same-store collection exemplar: 026e5ec2-fe08-4f91-8143-544fc75b7da5.
    ('19ee5ac6-e97d-4b22-8b4f-6cf1203ece03'::uuid,
     'Omega Seamaster Diver 300M Full Set Great Condition Like New 2025, 2100.30.42.20.01.010',
     'omega-seamaster-diver-300m-full-set-great-condition-like-new-2025-2100-30-42-20',
     '2100.30.42.20.01.010', 'Omega', '44e89a81-3366-4e09-8827-a0b8bae04702'::uuid,
     'Diver 300M', '6a9ae01b-b760-4a4d-88de-8a73ca3f6e92'::uuid),
    -- Same-store collection exemplar: c1a5ebf8-9f16-4235-a487-da4c2f9ead83.
    ('2cda30d6-25b8-4eba-8f09-9aa9bb6628e1'::uuid,
     'Omega Speedmaster 57 Heritage Models Co Axial Master Chronograph 40.5mm Steel on Leather Strap, 332.12.41.51.11.001',
     'omega-speedmaster-57-heritage-models-co-axial-master-chronograph-40-5mm-steel-on',
     '332.12.41.51.11.001', 'Omega', '44e89a81-3366-4e09-8827-a0b8bae04702'::uuid,
     'Heritage Models', '3aa77026-60be-4bf8-9636-7e25bdfce4c9'::uuid),
    -- Same-store collection exemplar: 1cfa5f36-3c27-4326-a89b-dca02ed401ee.
    ('530d811c-a0c8-45e2-b768-72b47c694ad1'::uuid,
     'Patek Philippe Nautilus Power Reserve, 3710/1A-001',
     'patek-philippe-nautilus-power-reserve-3710-1a-001',
     '3710/1A-001', 'Patek Philippe', '48e28c2b-7c42-4549-80f4-c96c19b90319'::uuid,
     'Nautilus', '342018e6-d299-42f1-a34c-9627d29bc591'::uuid),
    -- Same-store collection exemplar: 23af4469-a55b-4bdd-b8a0-7c90a35e6dd4.
    ('a1ab8d57-7066-4897-9180-626b786dd2a2'::uuid,
     'Breitling Top Time B01 Cobra Shelby, AB01763A1C1X1',
     'breitling-top-time-b01-cobra-shelby-ab01763a1c1x1',
     'AB01763A1C1X1', 'Breitling', 'e48abfd6-6dd0-49f7-b4f4-385ea83d35d5'::uuid,
     'Top Time', 'da4dbcdc-3a5a-429a-81e4-82e1cfc31f6d'::uuid)
)
update public.products as product
set brand_id = destination_brand.id,
    collection_id = destination_collection.id
from reviewed
join public.brands as destination_brand
  on destination_brand.id = reviewed.brand_id
 and destination_brand.name = reviewed.brand_name
 and destination_brand.store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
join public.collections as destination_collection
  on destination_collection.id = reviewed.collection_id
 and destination_collection.name = reviewed.collection_name
 and destination_collection.store_id = destination_brand.store_id
 and destination_collection.brand_id = destination_brand.id
where product.id = reviewed.product_id
  and product.store_id = destination_brand.store_id
  and product.brand_id = '916661e8-4543-4297-9d95-9cb98a79d0aa'::uuid
  and product.collection_id = '24868ca9-6ddf-46da-b699-97cbcbda859b'::uuid
  and product.name = reviewed.title
  and product.slug = reviewed.slug
  and product.reference_number = reviewed.reference_number
  and product.brand = reviewed.brand_name
  and product.family_id is null
  and product.status = 'active';
