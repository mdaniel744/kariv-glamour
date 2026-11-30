import { accessoryIncluded } from './listingFacts.js';
import { getProductAvailability } from './productMerchant.js';
import { productSlug } from './slug.js';
import { isRouteSegment } from './sitemapXml.js';

function knownText(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return /^(?:n\/?a|none|unknown|not specified|not available|[-–—]+)$/i.test(text) ? '' : text;
}

function matches(a, b) {
  const left = knownText(a).toLowerCase();
  return Boolean(left) && left === knownText(b).toLowerCase();
}

function sameFamily(product, candidate) {
  for (const field of ['collectionId', 'collectionSlug', 'collection', 'model']) {
    if (knownText(product[field]) && knownText(candidate[field])) return matches(product[field], candidate[field]);
  }
  return false;
}

// Display only recorded differences among the same-reference examples on this page.
function comparisonFacts(offers) {
  const facts = offers.map((offer) => ({
    dialColor: knownText(offer.dialColor) || null,
    boxIncluded: accessoryIncluded(offer.boxIncluded),
    papersIncluded: accessoryIncluded(offer.papersIncluded),
  }));
  const fields = Object.keys(facts[0]).filter((field) => {
    const knownValues = facts.map((row) => row[field]).filter((value) => value !== null);
    return new Set(knownValues.map((value) => String(value).toLowerCase())).size > 1;
  });
  return facts.map((row) => fields.filter((key) => row[key] !== null).map((key) => ({ key, value: row[key] })));
}

export function selectRelatedProducts(product, records, limit = 4) {
  if (!product?.brand || limit <= 0) return [];
  const exact = [], family = [], brand = [];
  const seenIds = new Set([product.id]);
  const seenSlugs = new Set([productSlug(product)]);
  // The brand catalogue already supplies newest first. Retain that order within each group.
  for (const candidate of records) {
    if (!candidate?.id || seenIds.has(candidate.id) || !matches(product.brand, candidate.brand)) continue;
    if (!getProductAvailability(candidate).inStock) continue;
    const slug = productSlug(candidate);
    if (!isRouteSegment(slug) || seenSlugs.has(slug)) continue;
    seenIds.add(candidate.id);
    seenSlugs.add(slug);
    if (matches(product.referenceNumber, candidate.referenceNumber)) exact.push(candidate);
    else if (sameFamily(product, candidate)) family.push(candidate);
    else brand.push(candidate);
  }
  const siblings = exact.slice(0, limit);
  const [, ...details] = comparisonFacts([product, ...siblings]);
  return [
    ...siblings.map((item, index) => details[index].length ? { ...item, comparisonFacts: details[index] } : item),
    ...family, ...brand,
  ].slice(0, limit);
}
