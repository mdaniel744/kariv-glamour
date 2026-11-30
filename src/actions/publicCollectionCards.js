'use server';

import { BRAND_COLLECTION_GROUPS, getBrandCollection } from '@/lib/brandCollectionRegistry';
import { SUPPORTED_LOCALES } from '@/lib/locales';
import { loadCollectionPageProducts } from '@/lib/seoProductLinks';

export async function readPublicCollectionCards(pageKey, slug, locale) {
  if (!SUPPORTED_LOCALES.includes(locale) || typeof pageKey !== 'string' ||
    !Object.hasOwn(BRAND_COLLECTION_GROUPS, pageKey) || typeof slug !== 'string') return [];
  const route = getBrandCollection(pageKey, slug);
  if (!route) return [];

  const { cards } = await loadCollectionPageProducts(route, locale);
  return cards ?? [];
}
