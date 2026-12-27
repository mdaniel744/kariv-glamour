import { connection } from 'next/server';
import { getPublishedProducts } from '@/lib/base44Server';
import { isCatalogDatabaseConfigured, STORE_ID } from '@/lib/supabaseData';
import { hasCurrentOffer } from '@/lib/contentIndexing';
import { inventoryReader, collectionOffers, selectCommercialPage } from '@/lib/commercialDiscovery';
import { BRAND_DATA } from '@/lib/constants';
import { SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import { BRAND_COLLECTION_ROUTES } from '@/lib/brandCollectionRegistry';
import { EDITORIAL_GUIDES } from '@/lib/editorialGuides';
import { canonicalSeoSlug, getResearchArticle } from '@/lib/watchResearch/articles';
import { sitemapUrlsetXml, xmlResponse } from '@/lib/sitemapXml';

export const dynamic = 'force-dynamic';

async function pageRecords(offers) {
  const entity = inventoryReader(offers);
  const availableBrands = new Set(offers.map(product => product.brand));
  const records = ['', 'brands', 'about', 'authentication', 'buyer-protection', 'customer-service', 'sell-trade']
    .map((path) => ({ path }));
  for (const brand of BRAND_DATA) if (availableBrands.has(brand.name)) records.push({ path: `brands/${brand.slug}` });
  for (const route of SEO_LANDING_ROUTES) {
    if (canonicalSeoSlug(route, SEO_LANDING_ROUTES) !== route.slug) continue;
    if (!route.pageData.isGuide) {
      const { products, destination } = await selectCommercialPage(entity, route);
      if (!products.length || destination) continue;
    }
    records.push({ path: route.slug, lastModified: route.pageData.isGuide ? getResearchArticle(route, 'de')?.dateModified : undefined });
  }
  for (const route of BRAND_COLLECTION_ROUTES) {
    if ((await collectionOffers(entity, route)).length) records.push({ path: `${route.pathPrefix}/${route.collection.slug}` });
  }
  for (const guide of EDITORIAL_GUIDES) records.push({ path: `guides/${guide.slug}`, lastModified: guide.dateModified });
  return records;
}

export async function GET() {
  await connection();
  try {
    if (!isCatalogDatabaseConfigured || !STORE_ID) throw new Error('Storefront catalog is not configured');
    const offers = (await getPublishedProducts()).filter(hasCurrentOffer);
    return xmlResponse(sitemapUrlsetXml(await pageRecords(offers)));
  } catch (error) {
    console.error('Unable to generate pages sitemap:', error?.message || 'Catalog unavailable');
    return new Response('Sitemap temporarily unavailable', {
      status: 503, headers: { 'Retry-After': '300', 'Cache-Control': 'no-store' },
    });
  }
}
