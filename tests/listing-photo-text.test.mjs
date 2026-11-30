import test from 'node:test';
import assert from 'node:assert/strict';
import { listingPhotoText, projectListingPhotoFields } from '../src/lib/listingPhotoText.js';
import { reviewedListingPhotos } from '../src/lib/reviewedListingPhotos.js';

test('reviewed photo copy follows its asset and language across reorderings', () => {
  const productId = '530e0505-7c11-4e14-a128-72cbba7f9b6f';
  const photos = Object.entries(reviewedListingPhotos[productId]);
  const [front, , , , back] = photos;
  const resolve = ([src, entry], locale) => listingPhotoText({ productId, src, locale, ...entry.source });
  assert.match(resolve(back, 'de').alt, /Gehäuseboden/);
  assert.match(resolve(front, 'cs').alt, /Čelní pohled/);
  assert.match(resolve(back, 'en').alt, /caseback/);
  assert.equal(resolve(back, 'en').description, '');
  assert.equal(listingPhotoText({ productId: 'different-dealer-listing', src: back[0], locale: 'de' }).alt, '');
});

test('dealer corrections and replacement images retain their own metadata', () => {
  const productId = '530e0505-7c11-4e14-a128-72cbba7f9b6f';
  const [src, entry] = Object.entries(reviewedListingPhotos[productId])[4];
  const edited = { productId, src, locale: 'cs', ...entry.source, alt: 'Dealer correction', description: 'Dealer caption' };
  assert.deepEqual(listingPhotoText(edited), { alt: 'Dealer correction', title: '', description: 'Dealer caption' });
  assert.deepEqual(listingPhotoText({ ...edited, src: 'replacement.jpg' }), listingPhotoText(edited));
  assert.equal(listingPhotoText({ productId, src, locale: 'de', alt: '' }).alt, '');
});

test('a reviewed lead stays with its URL when it moves, and a later seller edit retires the review', () => {
  const id = '00068899-510a-472d-b479-95e6c61f66e6';
  const [src] = Object.keys(reviewedListingPhotos[id]);
  const product = {
    id, productTitle: 'Rolex Submariner Date', productImages: ['replacement.jpg', src],
    imageAlts: ['Date window on the replacement dial', ''], imageTitles: ['', ''],
    imageDescriptions: ['The replacement photo was taken in daylight.', ''],
  };
  const german = projectListingPhotoFields(product, 'de');
  assert.equal(german.imageAlts[0], product.imageAlts[0]);
  assert.equal(german.imageDescriptions[0], product.imageDescriptions[0]);
  assert.match(german.imageAlts[1], /grüne Lünette/);
  assert.match(projectListingPhotoFields(product, 'cs').imageAlts[1], /zelená luneta/);
  product.imageDescriptions[1] = 'Replacement packaging in this photo';
  assert.equal(projectListingPhotoFields(product, 'de').imageAlts[1], '');
  assert.equal(projectListingPhotoFields(product, 'de').imageDescriptions[1], product.imageDescriptions[1]);
});

test('repeated product names use the gallery position while specific seller fields remain intact', () => {
  const product = {
    id: 'new-listing', productTitle: 'Blue watch', productTitle_de: 'Blaue Uhr',
    productImages: ['1.jpg', '2.jpg', '3.jpg'], imageAlts: [' Blue watch ', 'BLAUE UHR', 'Bracelet clasp stamp'],
    imageDescriptions: ['', '', 'Hallmark on the inside of the clasp'],
  };
  const projected = projectListingPhotoFields(product, 'de');
  assert.deepEqual(projected.imageAlts, ['', '', 'Bracelet clasp stamp']);
  assert.equal(projected.imageDescriptions[2], product.imageDescriptions[2]);
  assert.equal(product.imageAlts[0], ' Blue watch ');
});
