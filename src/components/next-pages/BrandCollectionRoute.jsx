import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import BrandCollectionPageClient from '@/components/next-pages/BrandCollectionPageClient';
import RelatedProductLinks from '@/components/seo/RelatedProductLinks';
import { getSeoProductLinks } from '@/lib/seoProductLinks';
import { collectionDescription, getBrandCollection, relatedCollections } from '@/lib/brandCollectionRegistry';
import { collectionSelection } from '@/lib/collectionProductSelection';
import { getSeoLandingRoute, getSeoLandingRouteForBrandPath, SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import { canonicalSeoSlug } from '@/lib/watchResearch/articles';
import {
  getSiteUrl,
  localizedField,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export async function buildBrandCollectionMetadata({ params }, routeKey) {
  const { locale, slug } = await params;
  const route = getBrandCollection(routeKey, slug);
  if (!route) {
    const seoRoute = getSeoLandingRouteForBrandPath(routeKey, slug);
    if (!seoRoute) return {};

    return localizedMetadata({
      locale,
      path: canonicalSeoSlug(seoRoute, SEO_LANDING_ROUTES),
      title: localizedField(seoRoute.pageData, 'title', locale),
      description: localizedField(seoRoute.pageData, 'description', locale),
      image: seoRoute.pageData.image,
    });
  }

  const name = route.collection.name;
  const description = collectionDescription(route.collection, locale);
  const title = locale === 'cs' ? `Hodinky ${route.brandName} ${name}` : locale === 'de'
    ? `${route.brandName} ${name} kaufen`
    : `Buy ${route.brandName} ${name} Watches`;

  return localizedMetadata({
    locale,
    path: `${route.pathPrefix}/${slug}`,
    title,
    description,
    image: route.collection.image,
  });
}

export default async function BrandCollectionRoute({ params, routeKey }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();

  const route = getBrandCollection(routeKey, slug);
  if (!route) {
    const seoRoute = getSeoLandingRouteForBrandPath(routeKey, slug);
    if (!seoRoute) notFound();

    // One researched article per intent, also when an old nested URL is used.
    permanentRedirect(`/${locale}/${canonicalSeoSlug(seoRoute, SEO_LANDING_ROUTES)}`);
  }

  const siteUrl = getSiteUrl();
  const url = `${siteUrl}/${locale}/${route.pathPrefix}/${slug}`;
  const name = `${route.brandName} ${route.collection.name}`;
  const description = collectionDescription(route.collection, locale);
  const family = relatedCollections(route);
  const guide = getSeoLandingRoute(route.collection.guideSlug);
  const navigationTitle = { en: `Explore ${name}`, de: `${name} entdecken`, cs: `Více o kolekci ${name}` }[locale];
  const productLinks = await getSeoProductLinks(
    route.brandName,
    collectionSelection(route.collection, route.collections),
    locale,
  );
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name,
      description,
      url,
      inLanguage: locale,
      about: { '@type': 'Brand', name: route.brandName },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: locale === 'cs' ? 'Úvod' : locale === 'de' ? 'Startseite' : 'Home', item: `${siteUrl}/${locale}` },
        { '@type': 'ListItem', position: 2, name: { en: 'Brands', de: 'Marken', cs: 'Značky' }[locale], item: `${siteUrl}/${locale}/brands` },
        { '@type': 'ListItem', position: 3, name: route.brandName, item: `${siteUrl}/${locale}/brands/${route.brandSlug}` },
        { '@type': 'ListItem', position: 4, name, item: url },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <BrandCollectionPageClient pageKey={route.pageKey} slug={slug} />
      <RelatedProductLinks locale={locale} products={productLinks} />
      {(family.length > 0 || guide) && (
        <nav aria-label={navigationTitle} className="mx-auto max-w-6xl px-5 pb-10 sm:px-7">
          <h2 className="mb-3 text-sm font-semibold text-foreground">{navigationTitle}</h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-primary underline underline-offset-4">
            {family.map((item) => (
              <li key={item.slug}><Link href={`/${locale}/${route.pathPrefix}/${item.slug}`}>{route.brandName} {item.name}</Link></li>
            ))}
            {guide && (
              <li><Link href={`/${locale}/${canonicalSeoSlug(guide, SEO_LANDING_ROUTES)}`}>{localizedField(guide.pageData, 'h1', locale)}</Link></li>
            )}
          </ul>
        </nav>
      )}
    </>
  );
}
