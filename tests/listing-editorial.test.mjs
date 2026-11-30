import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyListingEditorial, withReviewedCardTitle } from '../src/lib/listingEditorial.js';
import { matchesReviewedLocale, photoFingerprint, reviewedPhotoFingerprint } from '../src/lib/listingEditorialEvidence.js';
import { isProductIndexable } from '../src/lib/productIndexing.js';
import { productListingFacts, productLocalizedText, productMetaDescription, productMetaTitle } from '../src/lib/productMerchant.js';
import { productSlug } from '../src/lib/slug.js';

const languages = ['de', 'en', 'cs'];
const descriptions = {
  de: 'Die blaue Keramiklünette an diesem Exemplar zeigt eine kleine Kerbe bei zwölf Uhr.',
  en: 'The blue ceramic bezel on this example has a small nick beside the twelve o’clock marker.',
  cs: 'Modrá keramická luneta má na tomto kusu drobný vryp u značky na dvanácté hodině.',
};
const listing = {
  id: 'unreviewed-watch',
  isPublished: true,
  productTitle: 'Blue dial chronograph',
  productTitle_de: 'Chronograph mit blauem Zifferblatt',
  productTitle_cs: 'Chronograf s modrým ciferníkem',
  productDescription: '<p>' + descriptions.en + '</p>',
  productDescription_de: '<p>' + descriptions.de + '</p>',
  productDescription_cs: '<p>' + descriptions.cs + '</p>',
};

test('an excerpt uses the actual dealer sentence in the requested language and leaves the listing intact', () => {
  const source = structuredClone(listing);
  for (const locale of languages) {
    const result = applyListingEditorial(listing, locale);
    assert.equal(result['shortDescription_' + locale], descriptions[locale]);
    assert.equal(productMetaDescription(result, locale), descriptions[locale]);
    assert.equal(productSlug(result), productSlug(listing));
    assert.equal(isProductIndexable(result, locale), isProductIndexable(listing, locale));
    assert.deepEqual(applyListingEditorial(result, locale), result);
  }
  assert.deepEqual(listing, source);
});

test('new dealer summaries, meta copy, sparse translations and unpublished rows keep their own content', () => {
  for (const changed of [
    { shortDescription_cs: 'Shrnutí prodejce' },
    { metaDescription_cs: 'Popis přímo od prodejce' },
    { productDescription_cs: '' },
    { productTitle_cs: '' },
    { productDescription_cs: '<p>V dobrém stavu.</p>' },
    { isPublished: false },
  ]) {
    const record = { ...listing, ...changed };
    assert.equal(applyListingEditorial(record, 'cs'), record);
  }
  assert.equal(applyListingEditorial(listing, 'fr'), listing);
});

test('generic shop policies that mention a watch part do not become a product summary', () => {
  const policies = {
    de: [
      'Wir bieten auf Anfrage eine kostenlose Armbandanpassung an.',
      'Wir sind hier, um unseren Kunden zu helfen, ihren Kauf bestmöglich abzuschließen, für ein glückliches und zufriedenstellendes Ergebnis.',
      'Wir sind stolz darauf, gründlich und transparent in unseren Beschreibungen und Fotografien zu sein, damit das, was Sie erhalten, den Erwartungen standhält.',
    ],
    en: [
      'We offer complimentary bracelet sizing upon request.',
      'We ship via FedEx express overnight with full insurance and signature service.',
      'Models on leather straps may come with replacement straps should the original strap be deemed too worn/unhygienic.',
    ],
    cs: [
      'Na požádání nabízíme bezplatnou úpravu velikosti náramku.',
      'Před nákupem si od prodejce vyžádejte dostupné doklady o prohlídce, stavu a servisní historii konkrétních hodinek.',
      'Vyměněné řemínky jsou obvykle zakázkové řemínky ze stejného materiálu a se stejným vzhledem.',
    ],
  };
  for (const [locale, examples] of Object.entries(policies)) {
    for (const policy of examples) {
      const record = { ...listing, ['productDescription_' + locale]: '<p>' + policy + '</p>' };
      assert.equal(applyListingEditorial(record, locale), record, policy);
    }
  }
});

test('revised content on a previously reviewed watch is never overwritten by stale copy', () => {
  const record = { ...listing, id: '530e0505-7c11-4e14-a128-72cbba7f9b6f', dealerId: 'other-dealer' };
  for (const locale of languages) {
    assert.equal(matchesReviewedLocale(record, locale), false);
    assert.equal(applyListingEditorial(record, locale), record);
    assert.equal(withReviewedCardTitle(record, locale), record);
    const updated = { ...record, referenceNumber: 'CURRENT-39', caseDiameter: '39 mm' };
    const projected = applyListingEditorial(updated, locale);
    assert.ok(projected['shortDescription_' + locale].includes('CURRENT-39'));
    assert.ok(projected['shortDescription_' + locale].includes('39 mm'));
    assert.equal(projected['productDescription_' + locale], updated['productDescription_' + locale]);
    assert.equal(projected.reviewedBuyingNote, undefined);
  }
});

// An optional export allows the release check to replay the reviewed records
// exactly as mapProduct presents them. Dealer HTML stays outside the repo.
function assertStaleReviewUsesCurrentFacts(record, locale) {
  const original = structuredClone(record);
  const facts = productLocalizedText(original, 'shortDescription', locale) ? '' : productListingFacts(original, locale);
  const result = applyListingEditorial(record, locale);
  if (facts) {
    // The only allowed difference is a missing introduction supplied entirely
    // by the current seller fields. A stale title, snippet, buying note or
    // correction to seller HTML would all make this comparison fail.
    assert.deepEqual(result, { ...original, ['shortDescription_' + locale]: facts });
  } else {
    assert.equal(result, record);
  }
  assert.deepEqual(record, original);
  return result;
}

test('reviewed source records use unique public copy and keep dealer facts and canonical paths', {
  skip: !process.env.KARIV_EDITORIAL_QA_RECORDS,
}, () => {
  const products = JSON.parse(readFileSync(process.env.KARIV_EDITORIAL_QA_RECORDS, 'utf8'));
  assert.ok(products.length > 0);
  for (const locale of languages) {
    const seen = Object.fromEntries(['heading', 'title', 'snippet', 'introduction', 'detail'].map(field => [field, new Set()]));
    for (const product of products) {
      const source = structuredClone(product);
      const result = applyListingEditorial(product, locale);
      assert.equal(matchesReviewedLocale(product, locale), true);
      assert.ok(result.reviewedBuyingNote, product.id + ' ' + locale);
      const heading = result['productTitle_' + locale];
      assert.deepEqual(withReviewedCardTitle(product, locale), { ...product, reviewedCardTitle: { [locale]: heading } });
      assert.ok(heading && !/[-–—]/.test(heading));
      for (const [field, text] of Object.entries({
        heading,
        title: productMetaTitle(result, locale),
        snippet: productMetaDescription(result, locale),
        introduction: result['shortDescription_' + locale],
        detail: result.reviewedBuyingNote,
      })) {
        assert.ok(text && !seen[field].has(text), 'Empty or duplicate ' + field + ' for ' + product.id + ' ' + locale);
        seen[field].add(text);
      }
      assert.equal(productSlug(result), productSlug(product));
      assert.equal(isProductIndexable(result, locale), isProductIndexable(product, locale));
      assert.deepEqual(applyListingEditorial(result, locale), result);
      for (const key of ['productDescription', 'productDescription_' + locale, 'price', 'stockQuantity', 'dealerId', 'attributes']) {
        assert.deepEqual(result[key], product[key]);
      }
      assert.deepEqual(product, source);

      const edit = { ...product, ['productDescription_' + locale]: '<p>A dealer supplied new details about this watch.</p>' };
      const current = assertStaleReviewUsesCurrentFacts(edit, locale);
      if (result.reviewedSellerDescription) {
        assert.equal(current.reviewedSellerDescription, undefined);
        const baseEdit = { ...product, productDescription: '<p>The dealer updated the original description.</p>' };
        assertStaleReviewUsesCurrentFacts(baseEdit, locale);
      }
      assert.ok(matchesReviewedLocale(edit, languages.find(other => other !== locale)));
      for (const change of [
        { dealerId: 'reassigned' }, { productTitle: 'Updated listing' }, { referenceNumber: 'Updated reference' },
        { caseMaterial: 'Updated case' }, { condition: 'Updated grade' }, { scopeOfDelivery: 'Updated delivery contents' },
        { attributes: { ...product.attributes, 'Papers Included': 'Updated answer' } },
        { attributes: { ...product.attributes, 'Box Included': 'Updated answer' } },
      ]) {
        const modified = { ...product, ...change };
        assertStaleReviewUsesCurrentFacts(modified, locale);
      }
      const photo = reviewedPhotoFingerprint(product.id);
      if (photo) {
        const index = product.productImages.findIndex((_, position) => photoFingerprint(product, position) === photo);
        assert.notEqual(index, -1);
        const reordered = { ...product };
        for (const key of ['productImages', 'imageAlts', 'imageTitles', 'imageDescriptions']) {
          reordered[key] = ['Unrelated new photo', ...(product[key] || [])];
        }
        assert.ok(matchesReviewedLocale(reordered, locale));
        for (const key of ['productImages', 'imageAlts', 'imageTitles', 'imageDescriptions']) {
          const changed = [...(product[key] || [])];
          changed[index] = 'Changed accompanying photo or saved caption';
          const photoEdit = { ...product, [key]: changed };
          assert.equal(matchesReviewedLocale(photoEdit, locale), false);
          assertStaleReviewUsesCurrentFacts(photoEdit, locale);
        }
      } else {
        assert.ok(matchesReviewedLocale({ ...product, productImages: [] }, locale));
      }
      assert.ok(matchesReviewedLocale({ ...product, price: 1, stockQuantity: 0 }, locale));
    }
  }
});
