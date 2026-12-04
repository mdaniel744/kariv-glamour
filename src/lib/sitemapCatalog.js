import 'server-only';
import { unstable_cache } from 'next/cache';
import { connection } from 'next/server';
import { getLegalPages, getPublishedProducts } from '@/lib/base44Server';
import { Brands, isCatalogDatabaseConfigured, STORE_ID } from '@/lib/supabaseData';
import { getPublishedGuides } from '@/lib/publishedGuides';
import { EDITORIAL_GUIDES } from '@/lib/editorialGuides';
import { BRAND_DATA } from '@/lib/constants';
import { indexableGuideLocales } from '@/lib/guideIndexing';
import { indexableBrandLocales, indexableLegalLocales } from '@/lib/contentIndexing';
import { productSlug } from '@/lib/slug';
import { isProductIndexable } from '@/lib/productIndexing';
import { isRouteSegment, sitemapUrlsetXml, xmlResponse } from '@/lib/sitemapXml';

async function loadProducts() {
  const records = [{ path: 'shop' }];
  const [products, brands] = await Promise.all([getPublishedProducts(), Brands.list('brandName')]);
  const inventoryBrands = new Set();
  const dealers = new Set();
  for (const product of products) {
    if (!isProductIndexable(product, 'de')) continue;
    const slug = productSlug(product);
    if (!isRouteSegment(slug)) continue;
    records.push({ path: `product/${slug}`, lastModified: product.updated_date || product.created_date });
    if (product.brand) inventoryBrands.add(product.brand);
    if (isRouteSegment(product.dealerId)) dealers.add(product.dealerId);
  }
  for (const dealerId of dealers) records.push({ path: `dealer-profile/${encodeURIComponent(dealerId)}` });
  const curated = new Set(BRAND_DATA.map((brand) => brand.slug));
  for (const brand of brands) {
    if (!isRouteSegment(brand.slug) || curated.has(brand.slug)) continue;
    const locales = indexableBrandLocales(brand, inventoryBrands.has(brand.brandName));
    if (locales.length) records.push({ path: `brands/${brand.slug}`, locales });
  }
  return records;
}

const loadContent = unstable_cache(async () => {
  const [legal, guides] = await Promise.all([getLegalPages(), getPublishedGuides()]);
  const knownGuides = new Set(EDITORIAL_GUIDES.map((guide) => guide.slug));
  const records = [{ path: 'guides' }];
  for (const page of legal) {
    const locales = indexableLegalLocales(page);
    if (isRouteSegment(page.slug) && locales.length) records.push({ path: `legal/${page.slug}`, locales, lastModified: page.updated_date || page.created_date });
  }
  for (const guide of guides) {
    const slug = guide.slug || guide.id;
    if (!isRouteSegment(slug) || knownGuides.has(slug)) continue;
    const locales = indexableGuideLocales(guide);
    if (locales.length) records.push({ path: `guides/${slug}`, locales, lastModified: guide.updated_date || guide.created_date });
  }
  return records;
}, ['sitemap-content-v3-german', STORE_ID], { revalidate: 3600 });

// Inventory can change in ECOM between requests. Only editorial records use ISR.
export async function catalogSitemap(section) {
  await connection();
  try {
    if (!isCatalogDatabaseConfigured || !STORE_ID) throw new Error('Storefront catalog is not configured');
    const records = await (section === 'products' ? loadProducts() : loadContent());
    return xmlResponse(sitemapUrlsetXml(records));
  } catch (error) {
    console.error(`Unable to generate ${section} sitemap:`, error?.message || 'Catalog unavailable');
    return new Response('Sitemap temporarily unavailable', {
      status: 503, headers: { 'Retry-After': '300', 'Cache-Control': 'no-store' },
    });
  }
}
