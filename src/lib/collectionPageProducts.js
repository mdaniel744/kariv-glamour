import { withReviewedCardTitle } from './listingEditorial.js';
import { productSlug } from './slug.js';
import { localizedField } from './seo.js';
import { matchesBrandIdentity } from './seoProductIdentity.js';
import { shopCardProduct } from './shopCardProduct.js';
import { collectionSelection, getCollectionProducts } from './collectionProductSelection.js';

export async function selectCollectionPageProducts(entity, route, locale) {
  const selection = collectionSelection(route.collection, route.collections);
  // A valid related link can appear after the first 50 grid items.
  const products = await getCollectionProducts(entity, route.brandName, selection);
  const cards = products.slice(0, 50).map((product) =>
    shopCardProduct(withReviewedCardTitle(product, locale))
  );
  const links = products.filter((product) => matchesBrandIdentity(product, route.brandName)).slice(0, 4).map((product) => ({
    slug: productSlug(product),
    title: withReviewedCardTitle(product, locale).reviewedCardTitle?.[locale] || localizedField(product, 'productTitle', locale),
  })).filter((link) => link.slug && link.title);
  return { cards, links };
}
