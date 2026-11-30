import { reviewedListingPhotos } from './reviewedListingPhotos.js';

const photoFields = ['alt', 'title', 'description'];

function plainText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function listingPhotoText({ productId, src, locale, alt, title, description }) {
  const saved = { alt: plainText(alt), title: plainText(title), description: plainText(description) };
  const reviewed = reviewedListingPhotos[productId]?.[src];
  const translated = reviewed?.[locale];
  if (!translated || photoFields.some((field) => saved[field] !== plainText(reviewed.source[field]))) {
    return saved;
  }
  return { ...saved, ...translated };
}

// Project only this offer's selected locale into the existing gallery fields.
// The other languages and the full asset registry stay on the server.
export function projectListingPhotoFields(product, locale) {
  if (!reviewedListingPhotos[product.id] || !product.productImages?.length) return {};
  const photos = product.productImages.map((src, index) => listingPhotoText({
    productId: product.id,
    src,
    locale,
    alt: product.imageAlts?.[index],
    title: product.imageTitles?.[index],
    description: product.imageDescriptions?.[index],
  }));
  return {
    imageAlts: photos.map((photo) => photo.alt),
    imageTitles: photos.map((photo) => photo.title),
    imageDescriptions: photos.map((photo) => photo.description),
  };
}
