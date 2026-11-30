'use server';

import { BRAND_COLLECTION_GROUPS, getBrandCollection } from '@/lib/brandCollectionRegistry';
import { SUPPORTED_LOCALES } from '@/lib/locales';
import { loadCollectionPageProducts } from '@/lib/seoProductLinks';

export async function readPublicCollectionInventory(pageKey, slug, locale) {
  const empty = { cards: [], links: [] };
  if (!SUPPORTED_LOCALES.includes(locale) || typeof pageKey !== 'string' ||
    !Object.hasOwn(BRAND_COLLECTION_GROUPS, pageKey) || typeof slug !== 'string') return empty;
  const route = getBrandCollection(pageKey, slug);
  if (!route) return empty;

  const inventory = await loadCollectionPageProducts(route, locale);
  return inventory.cards == null ? empty : inventory;
}
