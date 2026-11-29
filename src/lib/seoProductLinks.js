import 'server-only';
import { Products } from './supabaseData.js';
import { productSlug } from './slug.js';
import { localizedField } from './seo.js';
import { matchesBrandIdentity } from './seoProductIdentity.js';
import { getCollectionProducts } from './collectionProductSelection.js';

export async function getSeoProductLinks(brand, selection, locale, limit = 4) {
  if (!brand) return [];
  try {
    const products = await getCollectionProducts(
      Products,
      brand,
      selection,
      limit,
      (product) => matchesBrandIdentity(product, brand),
    );
    return products.map((product) => ({
      slug: productSlug(product),
      title: localizedField(product, 'productTitle', locale),
    })).filter((product) => product.slug && product.title);
  } catch (error) {
    console.error('Unable to load SEO page product links:', error);
    return [];
  }
}
