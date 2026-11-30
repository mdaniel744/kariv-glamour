// Exact relationships checked against the imported offers and this store's reference records.
// Multiple descriptions of the Heritage offer disagree on the version, but identify the same family.
// The vintage GMT Master 1675 has no matching collection in this store.
const storeId = '7efd71bc-0287-4f40-8a2f-1de330c49522';

const pairs = {
  apCode: { brandId: "916661e8-4543-4297-9d95-9cb98a79d0aa", collectionId: "24868ca9-6ddf-46da-b699-97cbcbda859b" },
  omegaDiver: { brandId: "44e89a81-3366-4e09-8827-a0b8bae04702", collectionId: "6a9ae01b-b760-4a4d-88de-8a73ca3f6e92" },
  omegaHeritage: { brandId: "44e89a81-3366-4e09-8827-a0b8bae04702", collectionId: "3aa77026-60be-4bf8-9636-7e25bdfce4c9" },
  patekNautilus: { brandId: "48e28c2b-7c42-4549-80f4-c96c19b90319", collectionId: "342018e6-d299-42f1-a34c-9627d29bc591" },
  breitlingTopTime: { brandId: "e48abfd6-6dd0-49f7-b4f4-385ea83d35d5", collectionId: "da4dbcdc-3a5a-429a-81e4-82e1cfc31f6d" },
  breitlingHeritage: { brandId: "e48abfd6-6dd0-49f7-b4f4-385ea83d35d5", collectionId: "02658f29-e0a2-46a0-877c-742c8d960c1c" },
  unassigned: { brandId: null, collectionId: null },
  datejust: { brandId: "4e231d0c-5e3e-4f64-aaa8-b383cafcb675", collectionId: "040bc1a1-cc60-4649-b46e-2448ecc06a81" },
  ladyDatejust: { brandId: "4e231d0c-5e3e-4f64-aaa8-b383cafcb675", collectionId: "914056f9-6c6f-4362-a692-71c68ebf53ca" },
  yachtMaster: { brandId: "4e231d0c-5e3e-4f64-aaa8-b383cafcb675", collectionId: "ebcace9a-5507-43b6-add7-5a8178eae89f" },
  yachtMasterII: { brandId: "4e231d0c-5e3e-4f64-aaa8-b383cafcb675", collectionId: "2fccbd08-e0f3-4d16-b127-4d92e4fd538b" },
  laPanthere: { brandId: "0dc015f7-7317-4657-8d04-405a795687a0", collectionId: "fc397a01-63f7-4dd8-a824-9f65430007ae" },
  panthere: { brandId: "0dc015f7-7317-4657-8d04-405a795687a0", collectionId: "0ba94b29-2b94-45ee-8583-169bc00287c1" },
  gmtMasterII: { brandId: "4e231d0c-5e3e-4f64-aaa8-b383cafcb675", collectionId: "f0c5ad7c-ae58-45b4-a449-36ad72a52349" },
  rolexOnly: { brandId: "4e231d0c-5e3e-4f64-aaa8-b383cafcb675", collectionId: null },
};

const names = {
  "02658f29-e0a2-46a0-877c-742c8d960c1c": "SuperOcean Heritage",
  "040bc1a1-cc60-4649-b46e-2448ecc06a81": "Datejust",
  "0ba94b29-2b94-45ee-8583-169bc00287c1": "Panthère de Cartier",
  "0dc015f7-7317-4657-8d04-405a795687a0": "Cartier",
  "24868ca9-6ddf-46da-b699-97cbcbda859b": "Code 11.59",
  "2fccbd08-e0f3-4d16-b127-4d92e4fd538b": "Yacht Master ii",
  "342018e6-d299-42f1-a34c-9627d29bc591": "Nautilus",
  "3aa77026-60be-4bf8-9636-7e25bdfce4c9": "Heritage Models",
  "44e89a81-3366-4e09-8827-a0b8bae04702": "Omega",
  "48e28c2b-7c42-4549-80f4-c96c19b90319": "Patek Philippe",
  "4e231d0c-5e3e-4f64-aaa8-b383cafcb675": "Rolex",
  "6a9ae01b-b760-4a4d-88de-8a73ca3f6e92": "Diver 300M",
  "914056f9-6c6f-4362-a692-71c68ebf53ca": "Lady Datejust",
  "916661e8-4543-4297-9d95-9cb98a79d0aa": "Audemars Piguet",
  "da4dbcdc-3a5a-429a-81e4-82e1cfc31f6d": "Top Time",
  "e48abfd6-6dd0-49f7-b4f4-385ea83d35d5": "Breitling",
  "ebcace9a-5507-43b6-add7-5a8178eae89f": "Yacht Master",
  "f0c5ad7c-ae58-45b4-a449-36ad72a52349": "GMT-Master II",
  "fc397a01-63f7-4dd8-a824-9f65430007ae": "La panthere",
};

// Each imported offer had no SKU, dealer ID, or product family.
const offers = {
  "19ee5ac6-e97d-4b22-8b4f-6cf1203ece03": {
    title: "Omega Seamaster Diver 300M Full Set Great Condition Like New 2025, 2100.30.42.20.01.010",
    slug: "omega-seamaster-diver-300m-full-set-great-condition-like-new-2025-2100-30-42-20", reference: "2100.30.42.20.01.010",
    rawBrand: "Omega", before: pairs.apCode, after: pairs.omegaDiver,
  },
  "2cda30d6-25b8-4eba-8f09-9aa9bb6628e1": {
    title: "Omega Speedmaster 57 Heritage Models Co Axial Master Chronograph 40.5mm Steel on Leather Strap, 332.12.41.51.11.001",
    slug: "omega-speedmaster-57-heritage-models-co-axial-master-chronograph-40-5mm-steel-on", reference: "332.12.41.51.11.001",
    rawBrand: "Omega", before: pairs.apCode, after: pairs.omegaHeritage,
  },
  "530d811c-a0c8-45e2-b768-72b47c694ad1": {
    title: "Patek Philippe Nautilus Power Reserve, 3710/1A-001",
    slug: "patek-philippe-nautilus-power-reserve-3710-1a-001", reference: "3710/1A-001",
    rawBrand: "Patek Philippe", before: pairs.apCode, after: pairs.patekNautilus,
  },
  "a1ab8d57-7066-4897-9180-626b786dd2a2": {
    title: "Breitling Top Time B01 Cobra Shelby, AB01763A1C1X1",
    slug: "breitling-top-time-b01-cobra-shelby-ab01763a1c1x1", reference: "AB01763A1C1X1",
    rawBrand: "Breitling", before: pairs.apCode, after: pairs.breitlingTopTime,
  },
  "f394d4f5-2b5c-4fb1-bb82-98368945f898": {
    title: "Breitling Superocean Heritage B31 40 Green Mesh Bracelet 2026, AB3110361L1A1",
    slug: "breitling-superocean-heritage-b31-40-green-mesh-bracelet-2026-ab3110361l1a1", reference: "AB202033",
    rawBrand: "Breitling", before: pairs.apCode, after: pairs.breitlingHeritage,
  },
  "d47b6f39-913e-494d-b1de-aa68170da304": {
    title: "Rolex Datejust 41 Silver Index Dial Oyster 2021, 126334",
    slug: "rolex-datejust-41-silver-index-dial-oyster-2021-126334", reference: "126334",
    rawBrand: null, before: pairs.unassigned, after: pairs.datejust,
  },
  "0573d96a-bb85-4cd5-8b65-45e90f59439a": {
    title: "Rolex Lady Datejust Aubergine Diamond Dial Two Tone Rose Gold Fluted Bezel Oyster Bracelet, 279171",
    slug: "rolex-lady-datejust-aubergine-diamond-dial-two-tone-rose-gold-fluted-bezel-oyste", reference: "279171",
    rawBrand: "Rolex", before: pairs.datejust, after: pairs.ladyDatejust,
  },
  "10bcf0c7-9aad-495f-a5d6-07d1ed3ff5b7": {
    title: "Rolex Lady Datejust Silver Star Diamond Dial Two Tone Yellow Gold Smooth Bezel Oyster Bracelet, 279163",
    slug: "rolex-lady-datejust-silver-star-diamond-dial-two-tone-yellow-gold-smooth-bezel-o", reference: "279163",
    rawBrand: "Rolex", before: pairs.datejust, after: pairs.ladyDatejust,
  },
  "36a76dce-839e-43ec-9e24-1f278e32879a": {
    title: "Rolex Lady Datejust, 69178",
    slug: "rolex-lady-datejust-69178", reference: "69178",
    rawBrand: "Rolex", before: pairs.datejust, after: pairs.ladyDatejust,
  },
  "529ca08d-3c2e-48a1-8a52-36bd223a2f1d": {
    title: "Rolex Lady Datejust Fluted Two Tone Jubilee Grey Computer Diamond Dial 26mm, 69173",
    slug: "rolex-lady-datejust-fluted-two-tone-jubilee-grey-computer-diamond-dial-26mm-6917", reference: "69173",
    rawBrand: "Rolex", before: pairs.datejust, after: pairs.ladyDatejust,
  },
  "c1e74e10-63c7-456d-861b-75a306058963": {
    title: "Rolex Lady Datejust Pink Diamond Dial Stainless Steel Fluted Bezel Oyster Bracelet Brand New 2026, 279174",
    slug: "rolex-lady-datejust-pink-diamond-dial-stainless-steel-fluted-bezel-oyster-bracel", reference: "279174",
    rawBrand: "Rolex", before: pairs.datejust, after: pairs.ladyDatejust,
  },
  "9264d965-cbbb-4336-871e-790898579110": {
    title: "Rolex Yacht Master II Oyster 18K Yellow Gold White Dial Automatic Mens Watch 44mm, 116688",
    slug: "rolex-yacht-master-ii-oyster-18k-yellow-gold-white-dial-automatic-mens-watch-44m", reference: "116688",
    rawBrand: "Rolex", before: pairs.yachtMaster, after: pairs.yachtMasterII,
  },
  "ffe77328-8782-4b6d-a877-ec5fedbc4464": {
    title: "Rolex Yacht Master II 44mm White Dial Two Tone Rose Gold Ceramic Bezel, 116681",
    slug: "rolex-yacht-master-ii-44mm-white-dial-two-tone-rose-gold-ceramic-bezel-116681", reference: "116681",
    rawBrand: "Rolex", before: pairs.yachtMaster, after: pairs.yachtMasterII,
  },
  "93c8208f-e637-48f5-89e9-c8f90f3e8fd3": {
    title: "Cartier Panthère Steel and Gold Lady with Deployant, 1120",
    slug: "cartier-panth-re-steel-and-gold-lady-with-deployant-1120", reference: "1120",
    rawBrand: "Cartier", before: pairs.laPanthere, after: pairs.panthere,
  },
  "c186cd1a-4008-49ac-bb15-0b44f75c3946": {
    title: "Cartier Panthère de Cartier Large New Never Worn Full Set Travel Etui and Cleaning Kit, WSPN0011",
    slug: "cartier-panth-re-de-cartier-large-new-never-worn-full-set-travel-etui-and-cleani", reference: "wspn0011",
    rawBrand: "Cartier", before: pairs.laPanthere, after: pairs.panthere,
  },
  "c8275cb0-af86-40d0-92b1-2af9427aa95c": {
    title: "Cartier Panthère de Cartier Quartz Steel New 2026, WSPN0011",
    slug: "cartier-panth-re-de-cartier-quartz-steel-new-2026-wspn0011", reference: "wspn0011",
    rawBrand: "Cartier", before: pairs.laPanthere, after: pairs.panthere,
  },
  "ee520fb6-b53c-4526-a144-cdbc09e8dbc4": {
    title: "Cartier Panthère Solid 18ct Yellow Gold Ladies Watch Art Deco 22mm 2026 Service, 1070 2",
    slug: "cartier-panth-re-solid-18ct-yellow-gold-ladies-watch-art-deco-22mm-2026-service", reference: "1070 2",
    rawBrand: "Cartier", before: pairs.laPanthere, after: pairs.panthere,
  },
  "4e831ef5-1b93-4d21-bd05-4e0f6139c360": {
    title: "Rolex GMT Master Vintage Pepsi, 1675",
    slug: "rolex-gmt-master-vintage-pepsi-1675", reference: "1675",
    rawBrand: "Rolex", before: pairs.gmtMasterII, after: pairs.rolexOnly,
  },
};

function samePair(brandId, collectionId, pair) {
  return (brandId ?? null) === pair.brandId && (collectionId ?? null) === pair.collectionId;
}

function matchesIdentity(offer, title, slug, reference, sku, dealerId) {
  return offer.title === title && offer.slug === slug && offer.reference === reference
    && !sku && !dealerId;
}

// The store and its public route registry do not always use the same names
// or slugs. In particular, both Yacht Master records have the same stored slug.
const publicRoutes = [
  [pairs.datejust, 'Datejust', 'datejust'],
  [pairs.ladyDatejust, 'Lady-Datejust', 'lady-datejust'],
  [pairs.yachtMaster, 'Yacht-Master', 'yacht-master'],
  [pairs.yachtMasterII, 'Yacht-Master II', 'yacht-master-ii'],
  [pairs.panthere, 'Panthère de Cartier', 'panthere-de-cartier'],
  [pairs.breitlingHeritage, 'Superocean Heritage', 'superocean-heritage'],
  [pairs.breitlingTopTime, 'Top Time', 'top-time'],
  [pairs.omegaDiver, 'Seamaster Diver 300M', 'seamaster-diver-300m'],
  [pairs.patekNautilus, 'Nautilus', 'nautilus'],
  // Heritage Models is shared by Seamaster and Speedmaster. This route
  // applies only to the individually identified Speedmaster 57 offer.
  [pairs.omegaHeritage, 'Speedmaster', 'speedmaster', '2cda30d6-25b8-4eba-8f09-9aa9bb6628e1'],
].map(([pair, name, slug, offerId]) => ({ ...pair, name, slug, offerId }));

export function publicCollectionRoute(product) {
  const route = publicRoutes.find(item => item.collectionId === product.collectionId);
  if (!route || route.brandId !== product.brandId || names[route.brandId] !== product.brand
      || names[route.collectionId] !== product.collection) return null;
  if (route.offerId && (product.id !== route.offerId || !matchesIdentity(offers[route.offerId],
    product.productTitle, product.slug, product.referenceNumber, product.sku, product.dealerId))) return null;
  return route;
}

export function matchesPublicCollectionName(queryStoreId, collection, requestedNames) {
  return queryStoreId === storeId && publicRoutes.some(route =>
    route.collectionId === collection.id && route.brandId === collection.brand_id
    && names[route.collectionId] === collection.name && requestedNames.includes(route.name));
}

// A changed listing, a different store or an independently chosen relationship
// always wins. Lookups come from the same store as the catalog query.
export function withReviewedCatalogRelationship(row, brands, collections) {
  const offer = offers[row.id];
  if (!offer || row.store_id !== storeId || row.status !== 'active'
      || row.family_id !== null || row.dealer_id !== null || row.sku !== null
      || row.brand !== offer.rawBrand || row.attributes?.Collection != null
      || !matchesIdentity(offer, row.name, row.slug, row.reference_number, row.sku, row.dealer_id)
      || !samePair(row.brand_id, row.collection_id, offer.before)) return row;

  const { brandId, collectionId } = offer.after;
  const brand = brands[brandId];
  const collection = collections[collectionId];
  const validBrand = brand?.name === names[brandId];
  const validCollection = validBrand && collection && collection.name === names[collectionId]
    && collection.brand_id === brandId;
  return { ...row, brand_id: validBrand ? brandId : null, collection_id: validCollection ? collectionId : null };
}

// Keep the existing source signatures across this specific catalog correction.
// Other relationship changes, or changes to the identifying fields, still retire the review.
export function originalReviewedRelationship(product) {
  const offer = offers[product.id];
  if (!offer || !samePair(product.brandId, product.collectionId, offer.after)
      || !matchesIdentity(offer, product.productTitle, product.slug, product.referenceNumber, product.sku, product.dealerId)) return product;
  return { ...product, ...offer.before };
}

// Include the small set of potentially misfiled rows in the database read.
// The shaped, exact-match filter still decides which results to return.
export function relationshipCandidateIds(queryStoreId, column, values) {
  if (queryStoreId !== storeId) return [];
  const field = { brand_id: 'brandId', collection_id: 'collectionId' }[column];
  if (!field) return [];
  return Object.keys(offers).filter(id => {
    const { before, after } = offers[id];
    return before[field] !== after[field] && values.includes(after[field]);
  });
}
