import { reviewedListingPhotos } from './reviewedListingPhotos.js';

const photoFields = ['alt', 'title', 'description'];

function plainText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function listingPhotoText({ productId, src, locale, alt, title, description, allowUntranslated = true }) {
  const saved = { alt: plainText(alt), title: plainText(title), description: plainText(description) };
  const reviewed = reviewedListingPhotos[productId]?.[src];
  const translated = reviewed?.[locale];
  if (!translated || photoFields.some((field) => saved[field] !== plainText(reviewed.source[field]))) {
    return allowUntranslated ? saved : { alt: '', title: '', description: '' };
  }
  return { ...(allowUntranslated ? saved : { alt: '', title: '', description: '' }), ...translated };
}

// Project only this offer's selected locale into the existing gallery fields.
// The other languages and the full asset registry stay on the server.
export function projectListingPhotoFields(product, locale) {
  if (!product.productImages?.length) return {};
  const sourceNames = new Set([product.productTitle, product.productTitle_en, product.productTitle_de,
    product.productTitle_cs, product.productTitle_fr, product.productTitle_es].map(plainText).filter(Boolean).map((name) => name.toLowerCase()));
  const isListingName = (alt) => sourceNames.has(plainText(alt).toLowerCase());
  if (!reviewedListingPhotos[product.id] && !product.imageAlts?.some(isListingName)) return {};
  const photos = product.productImages.map((src, index) => listingPhotoText({
    productId: product.id,
    src,
    locale,
    allowUntranslated: !product.reviewedCardTitle?.de || locale === 'de',
    alt: product.imageAlts?.[index],
    title: product.imageTitles?.[index],
    description: product.imageDescriptions?.[index],
  }));
  return {
    // An alt copied from the listing name has no view-specific detail. Let the
    // gallery supply the displayed product name and this photo's current position.
    imageAlts: photos.map((photo) => isListingName(photo.alt) ? '' : photo.alt),
    imageTitles: photos.map((photo) => photo.title),
    imageDescriptions: photos.map((photo) => photo.description),
  };
}
