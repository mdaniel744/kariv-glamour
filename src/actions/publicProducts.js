'use server';

import { loadVerifiedProductRows } from '../lib/supabaseData.js';
import { supabaseAdmin } from '../lib/supabaseAdmin.js';
import { germanPublicationDecision } from '../lib/germanPublication.js';
import { applyListingEditorial } from '../lib/listingEditorial.js';
import { listingPhotoText } from '../lib/listingPhotoText.js';
import { isRouteSegment, productSlug } from '../lib/slug.js';
import { exactRouteCandidates, historicalTitleIndex } from '../lib/publicInventoryRoutes.js';
import archivedAliases from '../data/product-url-aliases.json' with { type: 'json' };

// Keep the review registry and the dealer's archived source prose server-side.
// Evaluate revision-bound editorial and photo corrections against original fields.
function projectEditions(rows) {
  return rows.flatMap(product => {
    const edition = germanPublicationDecision(product);
    if (edition.reason) return [];
    const display = applyListingEditorial(product, 'de');
    const germanSource = product.sourceLocale === 'de';
    const result = { ...product, reviewedBuyingNote: display.reviewedBuyingNote };
    const german = {
      productTitle: display.productTitle_de || edition.title,
      productDescription: display.reviewedSellerDescription?.de ?? edition.description,
      shortDescription: display.reviewedBuyingNote ? display.shortDescription_de
        : product.shortDescription_de || (germanSource && product.shortDescription) || display.shortDescription_de,
      metaTitle: display.metaTitle_de,
      metaDescription: display.metaDescription_de,
      googleMerchantTitle: product.googleMerchantTitle_de,
      googleMerchantDescription: product.googleMerchantDescription_de,
    };
    // If an editorial correction suppresses unrelated imported prose, use the
    // verified watch-specific introduction in its place.
    german.productDescription ||= german.shortDescription;
    for (const [field, value] of Object.entries(german)) {
      result[field] = value || (germanSource ? product[field] : '') || '';
      result[field + '_de'] = result[field];
      delete result[field + '_en'];
      delete result[field + '_cs'];
    }
    for (const key of Object.keys(result)) {
      if (key.endsWith('_en') || key.endsWith('_cs')) delete result[key];
    }
    if (germanPublicationDecision(result).reason) return [];
    result.reviewedCardTitle = { de: german.productTitle };
    const photos = edition.images.map(src => {
      const index = product.productImages.indexOf(src);
      return listingPhotoText({ productId: product.id, src, locale: 'de',
        alt: product.imageAlts[index], title: product.imageTitles[index], description: product.imageDescriptions[index],
        allowUntranslated: germanSource });
    });
    result.productImages = edition.images;
    result.featuredImage = edition.images[0];
    result.imageAlts = photos.map(photo => photo.alt);
    result.imageTitles = photos.map(photo => photo.title);
    result.imageDescriptions = photos.map(photo => photo.description);
    return [result];
  });
}

export async function readPublicProducts(query = {}) {
  const products = projectEditions(await loadVerifiedProductRows(query, supabaseAdmin));
  if (!products.length) return products;
  const includedIds = new Set(products.map(product => product.id));
  const allActive = Object.keys(query).every(key => key === 'isPublished');
  const competingIds = new Set();
  if (!allActive) {
    const candidates = await exactRouteCandidates(products.map(productSlug));
    for (const id of candidates) if (!includedIds.has(id)) competingIds.add(id);
  }
  const peers = competingIds.size ? projectEditions(await loadVerifiedProductRows({ id: [...competingIds] }, supabaseAdmin)) : [];
  const seen = new Set();
  const ambiguous = new Set();
  for (const product of [...products, ...peers]) {
    const slug = productSlug(product);
    if (seen.has(slug)) ambiguous.add(slug);
    seen.add(slug);
  }
  return products.filter(product => !ambiguous.has(productSlug(product)));
}

export async function findPublicProductBySlug(slug) {
  if (!isRouteSegment(slug)) return null;
  const exact = await exactRouteCandidates([slug]);
  const editions = exact.size ? projectEditions(await loadVerifiedProductRows({ id: [...exact] }, supabaseAdmin)) : [];
  // A canonical URL belongs to its eligible watch. Never use a retired alias
  // to redirect traffic away from another watch's current canonical address.
  const current = editions.filter(product => productSlug(product) === slug);
  if (current.length) return current.length === 1 ? current[0] : null;
  const archivedId = Object.hasOwn(archivedAliases, slug) ? archivedAliases[slug] : null;
  const candidates = archivedId ? [archivedId] : [...new Set([
    ...editions.map(product => product.id), ...((await historicalTitleIndex()).get(slug) || []),
  ])];
  if (!candidates.length) return null;
  const matches = await readPublicProducts({ id: candidates });
  return matches.length === 1 ? matches[0] : null;
}
