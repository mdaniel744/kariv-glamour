import test from 'node:test';
import assert from 'node:assert/strict';
import { isUsableDealerName, publicDealerWebsite, verifiedApplications } from '../src/lib/marketplaceDealers.js';
import { isProductIndexable } from '../src/lib/productIndexing.js';
import { buildDealerRatingSummaries } from '../src/lib/dealerRatingSummaries.js';

test('seller name must identify a business rather than a standalone address or contact field', () => {
  for (const value of [undefined, 7, '', '  ', '12345', ' 43 Quai Perrache, 69002 Lyon ',
    '43, quai Perrache', '69002 Lyon', 'Berliner Straße 32, 20095 Hamburg', '16 Main Street',
    'https://example.org', 'contact@example.org']) {
    assert.equal(isUsableDealerName(value), false, String(value));
  }
  for (const name of ['24 Watches', 'Kariv Glamour s.r.o.', 'Zeit & Uhr GmbH', '4th Avenue Watches', 'Montres de Lyon']) {
    assert.equal(isUsableDealerName(name), true, name);
  }
});

test('latest approved address cannot reopen an older dealer identity or rating', () => {
  const old = { dealer_user_id: 'shop', company_name: 'Uhren GmbH', created_at: '2026-01-01', status: 'approved' };
  const invalid = { ...old, company_name: '43 Quai Perrache, 69002 Lyon', created_at: '2026-02-01' };
  assert.equal(verifiedApplications([invalid, old], 'owner').size, 0);
  assert.deepEqual(buildDealerRatingSummaries({ dealerIds: ['shop'], applicationRows: [old, invalid] }), {});
  const corrected = { ...old, created_at: '2026-03-01' };
  assert.equal(verifiedApplications([invalid, corrected], 'owner').get('shop'), corrected);
});

test('sitemap and metadata exclude both held offers and address-only sellers', () => {
  const product = {
    id: 'bdaa235f-7fcb-4437-ac19-f52aaadc7fa2', isPublished: true, brand: 'IWC',
    dealerId: 'timing', dealerName: 'Zeit GmbH', referenceNumber: 'IW500107', condition: 'used',
    productImages: ['https://example.org/iwc.webp'], productTitle_de: 'IWC Portugieser',
    productDescription_de: 'Die Uhr hat ein blaues Zifferblatt und ein Armband aus Edelstahl.',
  };
  assert.equal(isProductIndexable(product), true);
  assert.equal(isProductIndexable({ ...product, dealerName: '43 Quai Perrache, 69002 Lyon' }), false);
  for (const id of ['cacafa00-9e0f-40e9-b67e-57fe011aad36', '4cacce1b-7463-46c9-846a-b97e0841a87a']) {
    assert.equal(isProductIndexable({ ...product, id }), false);
  }
});

test('dealer websites must be public web links', () => {
  for (const link of ['javascript:alert(1)', 'file:///test', '//example.org', 'https://user@example.org', 'https://localhost']) {
    assert.equal(publicDealerWebsite(link), '');
  }
  assert.equal(publicDealerWebsite(' https://seller.example/ '), 'https://seller.example/');
});
