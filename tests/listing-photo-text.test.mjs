import test from 'node:test';
import assert from 'node:assert/strict';
import { listingPhotoText } from '../src/lib/listingPhotoText.js';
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
