import { BRAND_DATA } from '@/lib/constants';
import { SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import { BRAND_COLLECTION_ROUTES } from '@/lib/brandCollectionRegistry';
import { EDITORIAL_GUIDES } from '@/lib/editorialGuides';
import { canonicalSeoSlug } from '@/lib/watchResearch/articles';
import { REVIEW_DATE } from '@/lib/watchResearch/sources';
import { sitemapUrlsetXml, xmlResponse } from '@/lib/sitemapXml';

export const dynamic = 'force-static';

export function GET() {
  const records = ['', 'brands', 'about', 'authentication', 'buyer-protection', 'customer-service', 'sell-trade']
    .map((path) => ({ path }));
  for (const brand of BRAND_DATA) records.push({ path: `brands/${brand.slug}` });
  for (const route of SEO_LANDING_ROUTES) {
    if (canonicalSeoSlug(route, SEO_LANDING_ROUTES) !== route.slug) continue;
    records.push({ path: route.slug, lastModified: route.pageData.isGuide ? REVIEW_DATE : undefined });
  }
  for (const route of BRAND_COLLECTION_ROUTES) records.push({ path: `${route.pathPrefix}/${route.collection.slug}` });
  for (const guide of EDITORIAL_GUIDES) records.push({ path: `guides/${guide.slug}`, lastModified: guide.dateModified });
  return xmlResponse(sitemapUrlsetXml(records));
}
