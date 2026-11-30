'use server';

import { loadBrandProducts } from '@/lib/base44Server';
import { brandCatalogProduct } from '@/lib/brandCatalogProduct';
import { SUPPORTED_LOCALES } from '@/lib/locales';

export async function readPublicBrandCards(brand, locale, limit) {
  if (typeof brand !== 'string' || !brand.trim() || !SUPPORTED_LOCALES.includes(locale)) return [];
  const products = await loadBrandProducts(brand, locale);
  return products.slice(0, limit).map(brandCatalogProduct);
}
