'use server';

import { loadVerifiedProductRows, STORE_ID } from '../lib/supabaseData.js';
import { supabaseAdmin } from '../lib/supabaseAdmin.js';
import { germanPublicationDecision } from '../lib/germanPublication.js';
import { projectProductLanguages } from '../lib/productEdition.js';
import { applyListingEditorial } from '../lib/listingEditorial.js';
import { listingPhotoText } from '../lib/listingPhotoText.js';
import { isRouteSegment, productSlug } from '../lib/slug.js';
import { exactRouteCandidates, historicalTitleIndex } from '../lib/publicInventoryRoutes.js';
import archivedAliases from '../data/product-url-aliases.json' with { type: 'json' };

// Keep the review registry and the dealer's archived source prose server-side.
// Evaluate revision-bound editorial and photo corrections against original fields.
function projectEditions(rows, detail = false) {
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
    }
    for (const key of Object.keys(result)) {
      if (/_(en|cs|fr|es)$/.test(key)) delete result[key];
    }
    if (germanPublicationDecision(result).reason) return [];
    result.reviewedCardTitle = { de: german.productTitle };
    result.productImages = edition.images;
    result.featuredImage = edition.images[0];
    Object.assign(result, galleryFields(product, edition.images, germanSource));
    return [projectProductLanguages(product, result, detail)];
  });
}

function galleryFields(original, images, allowUntranslated) {
  const photos = images.map(src => {
    const index = original.productImages.indexOf(src);
    return listingPhotoText({
      productId: original.id, src, locale: 'de', allowUntranslated,
      alt: original.imageAlts[index], title: original.imageTitles[index],
      description: original.imageDescriptions[index],
    });
  });
  return {
    imageAlts: photos.map(photo => photo.alt),
    imageTitles: photos.map(photo => photo.title),
    imageDescriptions: photos.map(photo => photo.description),
  };
}

// Some ECOM imports have no source language. Confirm the saved edition for
// this exact offer before projecting German media. Never expose SEO notes or
// use the gallery language to qualify an otherwise unpublished watch.
async function withGermanGallery(product, originals) {
  if (!supabaseAdmin || product.sourceLocale || !product.metaTitle_de || !product.metaDescription_de) return product;
  const original = originals.find(row => row.id === product.id);
  if (!original?.imageAlts?.some(Boolean)) return product;
  const { data, error } = await supabaseAdmin.from('product_seo')
    .select('settings->>locale,settings->>canonical_path,settings->>social_image,settings->>social_title,settings->>social_description')
    .eq('store_id', STORE_ID).eq('product_id', product.id).maybeSingle();
  if (error || data?.locale !== 'de' || data.canonical_path !== '/product/' + productSlug(product)
      || data.social_image !== product.featuredImage || data.social_title !== product.metaTitle_de
      || data.social_description !== product.metaDescription_de) return product;
  const fields = galleryFields(original, product.productImages, true);
  // The gallery already displays the slide counter and the page has a summary.
  // Reserve the visible caption for information specific to that photograph.
  fields.imageDescriptions = fields.imageDescriptions.map(text =>
    text === data.social_description || / · Händleraufnahme [0-9]+ von [0-9]+$/.test(text) ? '' : text);
  return { ...product, ...fields };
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
  const originals = exact.size ? await loadVerifiedProductRows({ id: [...exact] }, supabaseAdmin) : [];
  const editions = projectEditions(originals, true);
  // A canonical URL belongs to its eligible watch. Never use a retired alias
  // to redirect traffic away from another watch's current canonical address.
  const current = editions.filter(product => productSlug(product) === slug);
  if (current.length) return current.length === 1 ? withGermanGallery(current[0], originals) : null;
  const archivedId = Object.hasOwn(archivedAliases, slug) ? archivedAliases[slug] : null;
  const candidates = archivedId ? [archivedId] : [...new Set([
    ...editions.map(product => product.id), ...((await historicalTitleIndex()).get(slug) || []),
  ])];
  if (!candidates.length) return null;
  const matches = await readPublicProducts({ id: candidates });
  return matches.length === 1 ? matches[0] : null;
}
