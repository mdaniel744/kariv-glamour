// Offline release check against mapped, unmodified storefront product records.
//   node scripts/review-listing-evidence.mjs /local/catalog.json
//   node scripts/review-listing-evidence.mjs /local/catalog.json --fingerprints <reviewed-id> ...
// The second form prints evidence rows for an editor to compare after reviewing
// the source text. Neither form writes to the catalogue or the evidence file.
import { readFile, readdir } from 'node:fs/promises';
import { applyListingEditorial } from '../src/lib/listingEditorial.js';
import { matchesReviewedLocale, photoFingerprint, reviewedPhotoFingerprint, sourceFingerprint } from '../src/lib/listingEditorialEvidence.js';

const [fixturePath, option, ...ids] = process.argv.slice(2);
if (!fixturePath || (option && (option !== '--fingerprints' || !ids.length))) {
  throw new Error('Usage: node scripts/review-listing-evidence.mjs <mapped-catalog.json> [--fingerprints <reviewed-id> ...]');
}

const rows = JSON.parse(await readFile(fixturePath, 'utf8'));
if (!Array.isArray(rows)) throw new Error('Expected an array of mapped storefront records.');
const byId = new Map();
for (const row of rows) {
  if (!row?.id || byId.has(row.id)) throw new Error('Each mapped record needs a distinct product ID.');
  byId.set(row.id, row);
}

const languages = ['de', 'en', 'cs'];
const requiredFields = ['productTitle', 'productDescription', 'referenceNumber', 'condition', 'dealerId'];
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
        if (view['productTitle_' + locale] !== copy.title ||
            view['shortDescription_' + locale] !== copy.introduction ||
            view['metaTitle_' + locale] !== copy.metaTitle ||
            view['metaDescription_' + locale] !== copy.metaDescription ||
            view.reviewedBuyingNote !== copy.detail) {
          throw new Error(id + ' has reviewed ' + locale + ' copy missing from the storefront');
        }
      }
    }
  }
}
if (!option && !process.exitCode) console.log('Matched ' + selected.length + ' listings in all three languages.');
