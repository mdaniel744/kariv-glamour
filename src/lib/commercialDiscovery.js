import { getBrandCollection } from './brandCollectionRegistry.js';
import { collectionSelection, getCollectionProducts } from './collectionProductSelection.js';
import { hasCurrentOffer } from './contentIndexing.js';
import { landingCollectionLink } from './watchResearch/guideCollections.js';

// Match the catalogue's collection aliases, including parent and child models,
// against one verified inventory read. Never query the database per sitemap URL.
export function inventoryReader(offers) {
  return {
    filter(query, _sort, limit) {
      const matched = offers.filter(product => Object.entries(query).every(([field, value]) => {
        const values = Array.isArray(value) ? value : [value];
        return values.includes(product[field]) ||
          (field === 'collection' && !!product.collectionRouteName && values.includes(product.collectionRouteName));
      }));
      return matched.slice(0, limit);
    },
  };
}

export function collectionOffers(entity, route) {
  return getCollectionProducts(entity, route.brandName,
    collectionSelection(route.collection, route.collections), undefined, hasCurrentOffer);
}

// Match only the same search intent. Never collapse a gender, condition,
// movement or child-model selection into a broader brand/collection.
export function equivalentDestination(route) {
  const { pageData, brandSlug, pageKey } = route;
  if (pageData.isGuide || pageData.preOwnedOnly || pageData.clientFilter) return null;
  const filters = { ...pageData.collectionFilter, ...pageData.filter };
  if (!Object.keys(filters).length) return '/brands/' + brandSlug;
  if (Object.keys(filters).length !== 1 || !filters.collection) return null;
  const link = landingCollectionLink(route);
  if (!link) return null;
  const target = getBrandCollection(pageKey, link.path.split('/').pop());
  if (!target) return null;
  const selection = collectionSelection(target.collection, target.collections);
  const names = [].concat(selection.filter.collection);
  if (selection.clientFilter || ![].concat(filters.collection).every(name => names.includes(name))) return null;
  // Parent collections that include other models have a wider scope.
  if (target.collections.some(item => item.parentCollection === target.collection.name) &&
      !names.every(name => [].concat(filters.collection).includes(name))) return null;
  return link.path;
}

export async function selectCommercialPage(entity, route) {
  const products = await getCollectionProducts(entity, route.brandName, route.pageData, undefined, hasCurrentOffer);
  // The target must cover the selected watches. A temporary lack of offers
  // leaves the original landing page in place with noindex,follow.
  return { products, destination: products.length ? equivalentDestination(route) : null };
}
