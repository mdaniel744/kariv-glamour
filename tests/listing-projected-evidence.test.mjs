import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { matchesReviewedLocale, sourceFingerprint } from '../src/lib/listingEditorialEvidence.js';
import { observedEnglishProjection } from '../src/lib/listingProjectedEvidence.js';

const id = '575c93e1-daf8-4351-aa77-c3a3cd1c7c49';
const revision = '2026-10-04T15:50:50.904929+00:00';
const fields = ['productTitle', 'productDescription', 'shortDescription'];

test('the one historical English projection preserves native translations and metadata', () => {
  const original = {
    id, updated_date: revision, productTitle: 'Base name', productTitle_en: 'English name',
    productTitle_cs: 'Český název', metaTitle: 'Base SEO title', metaTitle_en: 'English SEO title',
  };
  const projection = observedEnglishProjection(original);
  assert.equal(projection.productTitle, 'English name');
  assert.equal(projection.productTitle_en, undefined);
  assert.equal(projection.productTitle_cs, original.productTitle_cs);
  assert.equal(projection.metaTitle, original.metaTitle);
  assert.equal(projection.metaTitle_en, original.metaTitle_en);
  assert.equal(original.productTitle, 'Base name');
  assert.equal(observedEnglishProjection({ ...original, id: 'another-watch' }), null);
  assert.equal(observedEnglishProjection({ ...original, updated_date: 'later revision' }), null);
});

test('a restored English override must match the observed text and the precise dealer revision', (context) => {
  const fixture = process.env.KARIV_EDITORIAL_QA_RECORDS;
  if (!fixture) return context.skip('Requires the local storefront product export');
  const observed = JSON.parse(readFileSync(fixture, 'utf8')).find(product => product.id === id);
  if (!observed) return context.skip('The export predates the later Daytona listing');

  const database = { ...observed };
  for (const field of fields) {
    database[`${field}_en`] = observed[field];
    database[field] = 'Separate underlying dealer text for ' + field;
  }
  for (const locale of ['en', 'de', 'cs']) {
    assert.notEqual(sourceFingerprint(database, locale), sourceFingerprint(observed, locale));
    assert.ok(matchesReviewedLocale(database, locale));
    assert.ok(matchesReviewedLocale({ ...database, price: 10, stockQuantity: 0 }, locale));
    assert.ok(matchesReviewedLocale({ ...observed, updated_date: 'later', price: 10 }, locale));
    for (const changes of [
      { updated_date: 'later' }, { productTitle: 'Dealer updated the base title', updated_date: 'later' },
      { referenceNumber: 'Different reference' }, { condition: 'Different grade' },
      { dealerId: 'New dealer' }, { slug: 'another-listing' }, { sku: 'Different SKU' },
      { metaDescription: 'Dealer edited the source snippet' }, { productDescription_en: 'New English copy' },
    ]) {
      assert.equal(matchesReviewedLocale({ ...database, ...changes }, locale), false);
    }
  }
  const germanEdit = { ...database, productDescription_de: 'Neu vom Verkäufer' };
  assert.equal(matchesReviewedLocale(germanEdit, 'de'), false);
  assert.ok(matchesReviewedLocale(germanEdit, 'en'));
  assert.ok(matchesReviewedLocale(germanEdit, 'cs'));
});
