import { asArray } from './base44Data.js';
import { normalizeCollectionKey } from './collectionOrdering.js';
import { getProductCondition } from './productCondition.js';

// A parent-tagged listing may belong on a child page only when its title or
// model identifies that child. An exact catalogue assignment is sufficient.
export function collectionSelection(collection, collections) {
  const names = (family) => [family.name, ...(family.catalogNames || [])];
  if (!collection.parentCollection) {
    const children = collections.filter((item) => item.parentCollection === collection.name);
    const assignments = [collection, ...children].flatMap(names);
    return { filter: { collection: assignments.length === 1 ? collection.name : assignments } };
  }
  const exact = names(collection);
  const parent = collections.find((item) => item.name === collection.parentCollection);
  const terms = [collection.name, ...(collection.modelAliases || [])].map(normalizeCollectionKey);
  return {
    filter: { collection: [...exact, ...(parent ? names(parent) : [collection.parentCollection])] },
    clientFilter: (product) => exact.includes(product.collection) || product.collectionRouteName === collection.name ||
      [product.model, product.productTitle, product.productTitle_en].some((value) => {
        const field = `-${normalizeCollectionKey(value)}-`;
        return terms.some((term) => field.includes(`-${term}-`));
      }),
  };
}

// The registries use both filter names. Some selections additionally depend on
// a model, calibre or case size that the catalogue cannot filter in SQL.
export async function getCollectionProducts(entity, brand, pageData, limit, include) {
  const query = { ...pageData?.collectionFilter, ...pageData?.filter, brand, isPublished: true };
  const predicate = pageData?.clientFilter;
  const requiresSelection = predicate || include || pageData?.preOwnedOnly;
  // Retain every title for identity checks. The renderer chooses the locale.
  const response = await entity.filter(query, '-created_date', requiresSelection ? undefined : limit);
  return asArray(response)
    .filter((product) => {
      if (pageData?.preOwnedOnly) {
        const condition = getProductCondition(product);
        const knownUsed = condition === 'https://schema.org/UsedCondition' || condition === 'https://schema.org/RefurbishedCondition';
        if (!knownUsed && !(product.isCertifiedPreOwned === true && !condition)) return false;
      }
      return (!predicate || predicate(product)) && (!include || include(product));
    })
    .slice(0, limit);
}
