import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestListingCopy } from '../src/lib/listingCopyDraft.js';
import { dealerListingPayload, emptyDealerListing } from '../src/lib/dealerListingDraft.js';

test('a dealer can turn recorded watch details into an editable English draft and save it through the existing listing form', () => {
  const draft = { ...emptyDealerListing(), productTitle: 'Omega Seamaster', referenceNumber: '2254.50', caseMaterial: 'Stainless Steel',
    dialColor: 'Black', movementType: 'Automatic', caseDiameter: '41 mm' };
  const fields = suggestListingCopy(draft, 'technical');
  assert.match(fields.metaTitle, /2254\.50/);
  assert.match(fields.shortDescription, /41 mm/);
  assert.match(fields.productDescription, /stainless steel case frames a black dial/);
  assert.match(fields.productDescription, /automatic movement/);
  assert.doesNotMatch(Object.values(fields).join(' '), /authentic|service|warranty|box|papers|in stock/i);
  const saved = dealerListingPayload({ ...draft, ...fields, metaTitle: 'My edited Omega title' });
  assert.equal(saved.metaTitle_en, 'My edited Omega title');
  assert.equal(saved.productDescription_en, fields.productDescription);
  assert.equal(saved.metaDescription_en, fields.metaDescription);
  assert.equal(saved.googleMerchantTitle, '');
});

test('drafts preserve seller prose, metadata and other languages', () => {
  const form = { productTitle_en: 'Omega Seamaster', productDescription_en: 'A small scratch is visible near the clasp.',
    metaTitle_en: 'Seller title', metaDescription_en: 'Seller snippet', shortDescription_en: 'Seller summary',
    productDescription_de: 'Beschreibung des Händlers', caseMaterial: 'Stainless Steel' };
  assert.deepEqual(suggestListingCopy(form), {});
  const { metaDescription_en, ...partlyFilled } = form;
  assert.deepEqual(suggestListingCopy(partlyFilled), { metaDescription: 'Seller summary' });
});

test('a title alone and unrecognised attributes do not manufacture product copy', () => {
  assert.deepEqual(suggestListingCopy({ productTitle: 'Watch', dialColor: 'Unknown', movementType: 'toString' }), {});
  assert.deepEqual(suggestListingCopy({ productTitle_de: 'Armbanduhr', dialColor: 'Black' }), {});
});

test('dealer notes stay with that watch and the optional draft style never replaces prose', () => {
  const draft = { ...emptyDealerListing(), productTitle: 'Omega Seamaster', dialColor: 'Black',
    caseMaterial: 'Stainless Steel', movementType: 'Automatic', draftObservation: 'I kept the old crown.' };
  assert.equal(suggestListingCopy(draft).productDescription, draft.draftObservation);
  assert.match(suggestListingCopy(draft, 'design').productDescription, /^The black dial.*\n\nI kept/);
  assert.match(suggestListingCopy(draft, 'technical').productDescription, /^I kept.*\n\nThe watch/);
  assert.equal(suggestListingCopy({ ...draft, draftObservation: '' }).productDescription, undefined);
  const payload = dealerListingPayload(draft);
  assert.equal(payload.productDescription_en, draft.draftObservation);
  assert.equal('draftObservation' in payload, false);
  assert.equal(suggestListingCopy({ ...draft, productDescription: 'Edited.' }, 'design').productDescription, undefined);
});
