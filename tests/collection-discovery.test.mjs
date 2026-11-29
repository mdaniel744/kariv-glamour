import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAND_COLLECTION_ROUTES, collectionDescription, getBrandCollection, relatedCollections } from '../src/lib/brandCollectionRegistry.js';
import { SEO_LANDING_ROUTES, getSeoLandingRoute } from '../src/lib/brandSeoRegistry.js';
import { collectionSelection, getCollectionProducts } from '../src/lib/collectionProductSelection.js';
import { canonicalSeoSlug } from '../src/lib/watchResearch/articles.js';

test('every collection has its own localized description and all family and guide links resolve', () => {
  for (const route of BRAND_COLLECTION_ROUTES) {
    const descriptions = ['en', 'de', 'cs'].map((locale) => collectionDescription(route.collection, locale));
    assert.ok(descriptions.every(Boolean), route.collection.slug);
    assert.equal(new Set(descriptions).size, 3, route.collection.slug);
    for (const target of relatedCollections(route)) {
      const destination = getBrandCollection(route.pageKey, target.slug);
      assert.ok(destination && relatedCollections(destination).includes(route.collection));
    }
    if (route.collection.guideSlug) {
      const guide = getSeoLandingRoute(route.collection.guideSlug);
      assert.equal(guide.pageData.isGuide, true);
      assert.equal(guide.pageKey, route.pageKey);
      assert.equal(guide.slug, canonicalSeoSlug(guide, SEO_LANDING_ROUTES));
    }
  }
});

function catalog(products) {
  return { filter(query, sort, limit) {
    const matches = products.filter((product) => Object.entries(query).every(([key, value]) =>
      Array.isArray(value) ? value.includes(product[key]) : product[key] === value
    ));
    return { data: limit ? matches.slice(0, limit) : matches };
  } };
}

const watch = (brand, fields) => ({ brand, isPublished: true, ...fields });
async function landing(slug, products, limit = 4) {
  const route = getSeoLandingRoute(slug);
  return getCollectionProducts(catalog(products), route.brandName, route.pageData, limit);
}

test('landing pages apply collection, gender and publication filters', async () => {
  const sub = watch('Rolex', { collection: 'Submariner', gender: 'Men' });
  const dj = watch('Rolex', { collection: 'Datejust', gender: 'Women' });
  const rows = [dj, { ...sub, isPublished: false }, sub];
  assert.deepEqual(await landing('rolex-submariner-kaufen', rows), [sub]);
  assert.deepEqual(await landing('rolex-damen', rows), [dj]);
});

test('model predicates run before the display limit and keep empty results empty', async () => {
  const quartz = watch('Grand Seiko', { movementType: 'Quartz' });
  const spring = watch('Grand Seiko', { movementType: 'Spring Drive' });
  assert.deepEqual(await landing('grand-seiko-spring-drive', [quartz, quartz, spring], 1), [spring]);
  assert.deepEqual(await landing('grand-seiko-snowflake', [watch('Grand Seiko', { referenceNumber: 'SBGA213' })]), []);
  const handWound = watch('IWC Schaffhausen', { movementType: 'In-house hand-wound' });
  assert.deepEqual(await landing('iwc-schaffhausen-automatic', [handWound]), []);
  const smaller = watch('TAG Heuer', { collection: 'Aquaracer', productTitle: 'TAG Heuer Aquaracer 200M' });
  const diver = { ...smaller, waterResistance: '300 m' };
  assert.deepEqual(await landing('tag-heuer-aquaracer-300m', [smaller, diver]), [diver]);
});

test('pre-owned selections require a known condition or explicit certification', async () => {
  for (const route of SEO_LANDING_ROUTES.filter((item) => !item.pageData.isGuide && item.slug.includes('gebraucht'))) {
    const watches = ['New', 'Unworn', 'Very Good', 'Unknown'].map((condition) => watch(route.brandName, { condition }));
    const certified = watch(route.brandName, { isCertifiedPreOwned: true });
    assert.deepEqual(await landing(route.slug, [...watches, certified]), [watches[2], certified], route.slug);
  }
});

test('parent and child assignments are supported without showing sibling models', async () => {
  const route = getBrandCollection('omega', 'seamaster-aqua-terra');
  const selection = collectionSelection(route.collection, route.collections);
  const exact = watch('Omega', { collection: 'Seamaster Aqua Terra 150M' });
  const legacy = watch('Omega', { collection: 'Seamaster', productTitle: 'OMEGA Aqua Terra 41 mm' });
  const sibling = watch('Omega', { collection: 'Seamaster', model: 'Planet Ocean GMT' });
  const rows = [sibling, legacy, exact];
  assert.deepEqual(await getCollectionProducts(catalog(rows), 'Omega', selection, 5), [legacy, exact]);
  assert.deepEqual(await landing('omega-seamaster-aqua-terra-kaufen', rows), [legacy, exact]);
  assert.deepEqual(await landing('omega-seamaster-kaufen', rows), rows);
});
