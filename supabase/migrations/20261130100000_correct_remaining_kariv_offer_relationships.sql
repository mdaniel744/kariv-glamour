-- Correct only the recorded offer identities and their reviewed previous relationships.
-- The existing four cross-brand corrections are in 20261130090000.
-- The Breitling variant remains unresolved. Both seller accounts establish SuperOcean Heritage.
-- The original GMT Master reference 1675 has no same-store collection to link.
with reviewed (id, title, slug, reference_number, seller_brand, previous_brand_id, previous_collection_id,
               brand_name, brand_id, collection_name, collection_id) as (
  values
    ('f394d4f5-2b5c-4fb1-bb82-98368945f898'::uuid,
     'Breitling Superocean Heritage B31 40 Green Mesh Bracelet 2026, AB3110361L1A1',
     'breitling-superocean-heritage-b31-40-green-mesh-bracelet-2026-ab3110361l1a1', 'AB202033',
     'Breitling', '916661e8-4543-4297-9d95-9cb98a79d0aa'::uuid, '24868ca9-6ddf-46da-b699-97cbcbda859b'::uuid,
     'Breitling', 'e48abfd6-6dd0-49f7-b4f4-385ea83d35d5'::uuid, 'SuperOcean Heritage', '02658f29-e0a2-46a0-877c-742c8d960c1c'::uuid),
    ('d47b6f39-913e-494d-b1de-aa68170da304'::uuid,
     'Rolex Datejust 41 Silver Index Dial Oyster 2021, 126334',
     'rolex-datejust-41-silver-index-dial-oyster-2021-126334', '126334',
     NULL, NULL::uuid, NULL::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Datejust', '040bc1a1-cc60-4649-b46e-2448ecc06a81'::uuid),
    ('0573d96a-bb85-4cd5-8b65-45e90f59439a'::uuid,
     'Rolex Lady Datejust Aubergine Diamond Dial Two Tone Rose Gold Fluted Bezel Oyster Bracelet, 279171',
     'rolex-lady-datejust-aubergine-diamond-dial-two-tone-rose-gold-fluted-bezel-oyste', '279171',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, '040bc1a1-cc60-4649-b46e-2448ecc06a81'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Lady Datejust', '914056f9-6c6f-4362-a692-71c68ebf53ca'::uuid),
    ('10bcf0c7-9aad-495f-a5d6-07d1ed3ff5b7'::uuid,
     'Rolex Lady Datejust Silver Star Diamond Dial Two Tone Yellow Gold Smooth Bezel Oyster Bracelet, 279163',
     'rolex-lady-datejust-silver-star-diamond-dial-two-tone-yellow-gold-smooth-bezel-o', '279163',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, '040bc1a1-cc60-4649-b46e-2448ecc06a81'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Lady Datejust', '914056f9-6c6f-4362-a692-71c68ebf53ca'::uuid),
    ('36a76dce-839e-43ec-9e24-1f278e32879a'::uuid,
     'Rolex Lady Datejust, 69178',
     'rolex-lady-datejust-69178', '69178',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, '040bc1a1-cc60-4649-b46e-2448ecc06a81'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Lady Datejust', '914056f9-6c6f-4362-a692-71c68ebf53ca'::uuid),
    ('529ca08d-3c2e-48a1-8a52-36bd223a2f1d'::uuid,
     'Rolex Lady Datejust Fluted Two Tone Jubilee Grey Computer Diamond Dial 26mm, 69173',
     'rolex-lady-datejust-fluted-two-tone-jubilee-grey-computer-diamond-dial-26mm-6917', '69173',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, '040bc1a1-cc60-4649-b46e-2448ecc06a81'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Lady Datejust', '914056f9-6c6f-4362-a692-71c68ebf53ca'::uuid),
    ('c1e74e10-63c7-456d-861b-75a306058963'::uuid,
     'Rolex Lady Datejust Pink Diamond Dial Stainless Steel Fluted Bezel Oyster Bracelet Brand New 2026, 279174',
     'rolex-lady-datejust-pink-diamond-dial-stainless-steel-fluted-bezel-oyster-bracel', '279174',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, '040bc1a1-cc60-4649-b46e-2448ecc06a81'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Lady Datejust', '914056f9-6c6f-4362-a692-71c68ebf53ca'::uuid),
    ('9264d965-cbbb-4336-871e-790898579110'::uuid,
     'Rolex Yacht Master II Oyster 18K Yellow Gold White Dial Automatic Mens Watch 44mm, 116688',
     'rolex-yacht-master-ii-oyster-18k-yellow-gold-white-dial-automatic-mens-watch-44m', '116688',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'ebcace9a-5507-43b6-add7-5a8178eae89f'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Yacht Master ii', '2fccbd08-e0f3-4d16-b127-4d92e4fd538b'::uuid),
    ('ffe77328-8782-4b6d-a877-ec5fedbc4464'::uuid,
     'Rolex Yacht Master II 44mm White Dial Two Tone Rose Gold Ceramic Bezel, 116681',
     'rolex-yacht-master-ii-44mm-white-dial-two-tone-rose-gold-ceramic-bezel-116681', '116681',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'ebcace9a-5507-43b6-add7-5a8178eae89f'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'Yacht Master ii', '2fccbd08-e0f3-4d16-b127-4d92e4fd538b'::uuid),
    ('93c8208f-e637-48f5-89e9-c8f90f3e8fd3'::uuid,
     'Cartier Panthère Steel and Gold Lady with Deployant, 1120',
     'cartier-panth-re-steel-and-gold-lady-with-deployant-1120', '1120',
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'fc397a01-63f7-4dd8-a824-9f65430007ae'::uuid,
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'Panthère de Cartier', '0ba94b29-2b94-45ee-8583-169bc00287c1'::uuid),
    ('c186cd1a-4008-49ac-bb15-0b44f75c3946'::uuid,
     'Cartier Panthère de Cartier Large New Never Worn Full Set Travel Etui and Cleaning Kit, WSPN0011',
     'cartier-panth-re-de-cartier-large-new-never-worn-full-set-travel-etui-and-cleani', 'wspn0011',
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'fc397a01-63f7-4dd8-a824-9f65430007ae'::uuid,
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'Panthère de Cartier', '0ba94b29-2b94-45ee-8583-169bc00287c1'::uuid),
    ('c8275cb0-af86-40d0-92b1-2af9427aa95c'::uuid,
     'Cartier Panthère de Cartier Quartz Steel New 2026, WSPN0011',
     'cartier-panth-re-de-cartier-quartz-steel-new-2026-wspn0011', 'wspn0011',
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'fc397a01-63f7-4dd8-a824-9f65430007ae'::uuid,
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'Panthère de Cartier', '0ba94b29-2b94-45ee-8583-169bc00287c1'::uuid),
    ('ee520fb6-b53c-4526-a144-cdbc09e8dbc4'::uuid,
     'Cartier Panthère Solid 18ct Yellow Gold Ladies Watch Art Deco 22mm 2026 Service, 1070 2',
     'cartier-panth-re-solid-18ct-yellow-gold-ladies-watch-art-deco-22mm-2026-service', '1070 2',
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'fc397a01-63f7-4dd8-a824-9f65430007ae'::uuid,
     'Cartier', '0dc015f7-7317-4657-8d04-405a795687a0'::uuid, 'Panthère de Cartier', '0ba94b29-2b94-45ee-8583-169bc00287c1'::uuid),
    ('4e831ef5-1b93-4d21-bd05-4e0f6139c360'::uuid,
     'Rolex GMT Master Vintage Pepsi, 1675',
     'rolex-gmt-master-vintage-pepsi-1675', '1675',
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, 'f0c5ad7c-ae58-45b4-a449-36ad72a52349'::uuid,
     'Rolex', '4e231d0c-5e3e-4f64-aaa8-b383cafcb675'::uuid, NULL, NULL::uuid)
)
update public.products as product
set brand_id = reviewed.brand_id, collection_id = reviewed.collection_id
from reviewed
join public.brands as brand
  on brand.id = reviewed.brand_id and brand.name = reviewed.brand_name
 and brand.store_id = '7efd71bc-0287-4f40-8a2f-1de330c49522'::uuid
left join public.collections as collection
  on collection.id = reviewed.collection_id and collection.name = reviewed.collection_name
 and collection.store_id = brand.store_id and collection.brand_id = brand.id
where product.id = reviewed.id and product.store_id = brand.store_id
  and (reviewed.collection_id is null or collection.id is not null)
  and product.brand_id is not distinct from reviewed.previous_brand_id
  and product.collection_id is not distinct from reviewed.previous_collection_id
  and product.name = reviewed.title and product.slug = reviewed.slug
  and product.reference_number = reviewed.reference_number
  and product.brand is not distinct from reviewed.seller_brand
  and product.sku is null and product.dealer_id is null and product.family_id is null
  and (product.attributes ->> 'Collection') is null
  and product.status = 'active';
