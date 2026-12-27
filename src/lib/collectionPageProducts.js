import { withReviewedCardTitle } from './listingEditorial.js';
import { productSlug } from './slug.js';
import { localizedField } from './seo.js';
import { matchesBrandIdentity } from './seoProductIdentity.js';
import { shopCardProduct } from './shopCardProduct.js';
import { collectionSelection, getCollectionProducts } from './collectionProductSelection.js';

export async function selectCollectionPageProducts(entity, route, locale, include) {
  const selection = collectionSelection(route.collection, route.collections);
  const products = await getCollectionProducts(entity, route.brandName, selection, undefined, include);
  const cards = products.slice(0, 50).map((product) =>
    shopCardProduct(withReviewedCardTitle(product, locale))
  );
  // Keep galleries and client payloads bounded. Older offers have ordinary
  // links in the same collection section, without repeating the card URLs.
  const seen = new Set(cards.map(productSlug));
  const links = [];
  for (const product of products.slice(cards.length)) {
    const slug = productSlug(product);
    if (!slug || seen.has(slug) || !matchesBrandIdentity(product, route.brandName)) continue;
    const title = withReviewedCardTitle(product, locale).reviewedCardTitle?.[locale] || localizedField(product, 'productTitle', locale);
    if (!title) continue;
    links.push({ slug, title });
    seen.add(slug);
  }
  return { cards, links };
}
