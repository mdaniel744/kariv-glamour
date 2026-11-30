import assert from 'node:assert/strict';
import test from 'node:test';
import { BRAND_COLLECTION_ROUTES, listingCollectionPath } from '../src/lib/brandCollectionRegistry.js';
import { getSeoLandingRoute, SEO_LANDING_ROUTES } from '../src/lib/brandSeoRegistry.js';
import { listingNavigation } from '../src/lib/listingNavigation.js';
import { canonicalSeoSlug } from '../src/lib/watchResearch/articles.js';

test('only unambiguous saved model and family evidence produces a specific collection link', () => {
  const watch = { brand: 'Omega', collection: 'Seamaster' };
  assert.equal(listingCollectionPath({ ...watch, model: 'Seamaster Planet Ocean GMT' }), '/omega/seamaster-planet-ocean-gmt');
  assert.equal(listingCollectionPath({ ...watch, productTitle: 'Omega Seamaster Aqua Terra 150M' }), '/omega/seamaster-aqua-terra');
  assert.equal(listingCollectionPath({ ...watch, model: 'Aqua Terra or Planet Ocean' }), '/omega/seamaster');
  assert.equal(listingCollectionPath({ ...watch, collection: '', model: 'Aqua Terra or Planet Ocean' }), null);
  assert.equal(listingCollectionPath({ ...watch, collection: '', productTitle: 'Compare Omega Planet Ocean' }), null);
  assert.equal(listingCollectionPath({ ...watch, collectionSlug: 'speedmaster' }), null);
  assert.equal(listingCollectionPath({ ...watch, collection: 'Moonwatch Professional', collectionSlug: 'moonwatch-professional' }), '/omega/speedmaster-moonwatch');
  assert.equal(listingCollectionPath({ ...watch, collection: 'Moonwatch Professional', collectionSlug: 'unmapped' }), null);
});

test('recorded store slugs and registry fallbacks cannot point at another registered maker', () => {
  assert.deepEqual(listingNavigation({ brand: 'Unknown watchmaker', model: 'Black Bay' }, 'de'), { brandSlug: undefined, links: [] });
  assert.deepEqual(listingNavigation({ brand: 'Unregistered', brandSlug: 'independent-maker' }, 'de'), { brandSlug: 'independent-maker', links: [] });
  assert.deepEqual(listingNavigation({ brand: 'Rolex', brandSlug: 'omega' }, 'en'), { brandSlug: undefined, links: [] });
  assert.deepEqual(listingNavigation({ brand: 'Rolex', brandSlug: '../wrong' }, 'en'), { brandSlug: undefined, links: [] });
  assert.deepEqual(listingNavigation({ brand: 'Omega', collection: 'Unverified family' }, 'en').links.map((link) => link.path), ['/omega-story']);
  const { links } = listingNavigation({ brand: 'IWC Schaffhausen', model: 'Ingenieur' }, 'en');
  assert.deepEqual(links.map((link) => link.path), ['/iwc-schaffhausen/ingenieur', '/iwc-schaffhausen-ingenieur-guide']);
});

test('every registered collection links to itself and a canonical same-brand article with current locale labels', () => {
  for (const { brandName: brand, collection, pathPrefix, pageKey } of BRAND_COLLECTION_ROUTES) {
    for (const locale of ['en', 'de', 'cs']) {
      const [family, article] = listingNavigation({ brand, collectionSlug: collection.slug }, locale).links;
      assert.equal(family.path, `/${pathPrefix}/${collection.slug}`);
      assert.ok(family.label.includes(collection.name));
      const guide = getSeoLandingRoute(article.path.slice(1));
      assert.equal(guide.pageKey, pageKey);
      assert.equal(guide.pageData.isGuide, true);
      assert.equal(article.path, `/${canonicalSeoSlug(guide, SEO_LANDING_ROUTES)}`);
      assert.equal(article.label, guide.pageData[`h1_${locale}`]);
    }
  }
});
