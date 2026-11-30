// Offline release check against mapped, unmodified storefront product records.
//   node scripts/review-listing-evidence.mjs /local/catalog.json
//   node scripts/review-listing-evidence.mjs /local/catalog.json --coverage
//   node scripts/review-listing-evidence.mjs /local/catalog.json --fingerprints <reviewed-id> ...
// All modes read the supplied export without changing the catalog.
import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { applyListingEditorial } from '../src/lib/listingEditorial.js';
import { matchesReviewedLocale, photoFingerprint, reviewedPhotoFingerprint, sourceFingerprint } from '../src/lib/listingEditorialEvidence.js';
import { productLocalizedText } from '../src/lib/productMerchant.js';

const languages = ['de', 'en', 'cs'];
const requiredFields = ['productTitle', 'productDescription', 'referenceNumber', 'condition', 'dealerId'];

async function loadAuthoredReviews() {
  const authored = new Map();
  const directory = new URL('../src/data/listing-editorial/', import.meta.url);
  for (const file of (await readdir(directory)).filter(name => name.endsWith('.js')).sort()) {
    const { default: offers } = await import(new URL(file, directory));
    for (const [id, translations] of Object.entries(offers)) {
      if (authored.has(id)) throw new Error('Duplicate review in ' + file + ' for ' + id);
      for (const locale of languages) {
        for (const field of ['title', 'introduction', 'detail', 'metaTitle', 'metaDescription']) {
          if (!translations[locale]?.[field]?.trim()) throw new Error([file, id, locale, field].join(' ') + ' is missing');
        }
      }
      authored.set(id, translations);
    }
  }
  return authored;
}

function displaysReview(view, locale, copy) {
  return view[`productTitle_${locale}`] === copy.title
    && view[`shortDescription_${locale}`] === copy.introduction
    && view[`metaTitle_${locale}`] === copy.metaTitle
    && view[`metaDescription_${locale}`] === copy.metaDescription
    && view.reviewedBuyingNote === copy.detail;
}

export function catalogCoverage(inputPath, records, authored, project = applyListingEditorial) {
  const locales = Object.fromEntries(languages.map(locale => [locale, {
    currentReview: 0, unreviewed: 0, staleReview: 0, savedSeoPair: 0, sourceTitleAndCopy: 0,
  }]));
  const reviewQueue = [];
  const sourceGaps = [];
  let published = 0;
  for (const product of records) {
    if (typeof product.isPublished !== 'boolean') throw new Error('Missing mapped isPublished flag for ' + product.id);
    if (!product.isPublished) continue;
    if (Object.hasOwn(product, 'reviewedBuyingNote')) throw new Error('Expected source before editorial projection for ' + product.id);
    published++;
    const reviewGaps = {};
    const missing = {};
    for (const locale of languages) {
      const count = locales[locale];
      const copy = authored.get(product.id)?.[locale];
      const state = !copy ? 'unreviewed' : displaysReview(project(product, locale), locale, copy) ? 'currentReview' : 'staleReview';
      count[state]++;
      if (state !== 'currentReview') reviewGaps[locale] = state;
      const text = field => productLocalizedText(product, field, locale);
      const absent = ['metaTitle', 'metaDescription'].filter(field => !text(field));
      if (!absent.length) count.savedSeoPair++;
      const hasTitle = Boolean(text('productTitle'));
      const hasCopy = Boolean(text('shortDescription') || text('productDescription'));
      if (hasTitle && hasCopy) count.sourceTitleAndCopy++;
      if (!hasTitle) absent.push('productTitle');
      if (!hasCopy) absent.push('shortDescriptionOrProductDescription');
      if (absent.length) missing[locale] = absent;
    }
    const reference = { id: product.id, slug: product.slug || null };
    if (Object.keys(reviewGaps).length) reviewQueue.push({ ...reference, locales: reviewGaps });
    if (Object.keys(missing).length) sourceGaps.push({ ...reference, locales: missing });
  }
  return {
    scope: 'Published rows in the supplied mapped source export', inputPath,
    inputRecords: records.length, published, unpublished: records.length - published,
    fullyReviewed: published - reviewQueue.length, complete: published > 0 && !reviewQueue.length,
    locales, reviewQueue, sourceGaps,
  };
}

function verifyReviews(byId, authored, option, ids) {
  const selected = option ? [...new Set(ids)].sort() : [...authored.keys()].sort();
  for (const id of selected) {
    if (!authored.has(id)) throw new Error('No reviewed copy for ' + id);
    const product = byId.get(id);
    if (!product?.attributes || !requiredFields.every(key => Object.hasOwn(product, key))) {
      throw new Error('Missing or incomplete mapped source for ' + id);
    }
    const translations = authored.get(id);
    const photo = translations.sourcePhoto;
    let photoSignature;
    if (photo) {
      const index = product.productImages?.findIndex(src => src.split('/').pop() === photo) ?? -1;
      if (index < 0) throw new Error('Reviewed photograph missing for ' + id);
      photoSignature = photoFingerprint(product, index);
    }
    if (option) {
      const signatures = languages.map(locale => "'" + sourceFingerprint(product, locale) + "'");
      if (photoSignature) signatures.push("'" + photoSignature + "'");
      console.log("  '" + id + "': [" + signatures.join(', ') + '],');
    } else {
      const stale = languages.filter(locale => !matchesReviewedLocale(product, locale));
      if (photoSignature !== reviewedPhotoFingerprint(id)) stale.push('photograph');
      if (stale.length) {
        console.error(id + ' has missing or changed evidence for ' + stale.join(', '));
        process.exitCode = 1;
      } else if (product.isPublished) {
        for (const locale of languages) {
          const view = applyListingEditorial(product, locale);
          const copy = translations[locale];
          if (!displaysReview(view, locale, copy)) {
            throw new Error(id + ' has reviewed ' + locale + ' copy missing from the storefront');
          }
        }
      }
    }
  }
  if (!option && !process.exitCode) console.log('Matched ' + selected.length + ' listings in all three languages.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [fixturePath, option, ...ids] = process.argv.slice(2);
  if (!fixturePath || (option && !(option === '--coverage' && !ids.length) && !(option === '--fingerprints' && ids.length))) {
    throw new Error('Usage: node scripts/review-listing-evidence.mjs <mapped-catalog.json> [--coverage | --fingerprints <reviewed-id> ...]');
  }
  const rows = JSON.parse(await readFile(fixturePath, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('Expected an array of mapped storefront records.');
  const byId = new Map();
  for (const row of rows) {
    if (!row?.id || byId.has(row.id)) throw new Error('Each mapped record needs a distinct product ID.');
    byId.set(row.id, row);
  }
  const authored = await loadAuthoredReviews();
  if (option === '--coverage') {
    const report = catalogCoverage(fixturePath, rows, authored);
    console.log(JSON.stringify(report, null, 2));
    if (!report.complete) process.exitCode = 1;
  } else {
    verifyReviews(byId, authored, option, ids);
  }
}
