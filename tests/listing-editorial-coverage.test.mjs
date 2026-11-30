import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogCoverage } from '../scripts/review-listing-evidence.mjs';

const copy = { title: 'Reviewed heading', introduction: 'Intro', detail: 'Buying note', metaTitle: 'SEO title', metaDescription: 'SEO description' };
const review = { en: copy, de: copy, cs: copy };
const product = { id: 'current', slug: 'current-watch', isPublished: true, productTitle: 'Source heading',
  productDescription: 'Seller copy', metaTitle: 'Original title', metaDescription: 'Original description' };
const registry = new Map([['current', review], ['updated', review]]);

test('published inventory includes current, changed and unknown listings, with source coverage separate from editorial copy', () => {
  const updated = { ...product, id: 'updated', slug: 'changed-watch' };
  const added = { ...product, id: 'new', slug: 'new-watch', metaTitle: '', shortDescription_de: '<p> </p>' };
  const project = (row, locale) => {
    if (row.id === 'updated' && locale === 'de') return { ...row, shortDescription_de: 'Ordinary fallback' };
    return { ...row, [`productTitle_${locale}`]: copy.title, [`shortDescription_${locale}`]: copy.introduction,
      [`metaTitle_${locale}`]: copy.metaTitle, [`metaDescription_${locale}`]: copy.metaDescription, reviewedBuyingNote: copy.detail };
  };
  const report = catalogCoverage('fixture.json', [product, updated, added, { id: 'draft', isPublished: false }], registry, project);
  assert.equal(report.inputPath, 'fixture.json');
  assert.deepEqual([report.inputRecords, report.published, report.unpublished, report.fullyReviewed, report.complete], [4, 3, 1, 1, false]);
  assert.deepEqual(report.locales.en, { currentReview: 2, unreviewed: 1, staleReview: 0, savedSeoPair: 2, sourceTitleAndCopy: 3 });
  assert.deepEqual(report.locales.de, { currentReview: 1, unreviewed: 1, staleReview: 1, savedSeoPair: 0, sourceTitleAndCopy: 0 });
  assert.deepEqual(report.reviewQueue, [
    { id: 'updated', slug: 'changed-watch', locales: { de: 'staleReview' } },
    { id: 'new', slug: 'new-watch', locales: { de: 'unreviewed', en: 'unreviewed', cs: 'unreviewed' } },
  ]);
  assert.deepEqual(report.sourceGaps.find(row => row.id === 'new').locales.en, ['metaTitle']);
  assert.ok(report.sourceGaps.find(row => row.id === 'new').locales.de.includes('shortDescriptionOrProductDescription'));
  assert.equal(catalogCoverage('fixture.json', [product], registry, project).complete, true);
});

test('empty published scope and non-source records cannot signal complete coverage', () => {
  assert.equal(catalogCoverage('drafts.json', [{ ...product, isPublished: false }], registry).complete, false);
  assert.throws(() => catalogCoverage('bad.json', [{ id: product.id }], registry), /isPublished/);
  assert.throws(() => catalogCoverage('enriched.json', [{ ...product, reviewedBuyingNote: 'Projected' }], registry), /before editorial projection/);
});
