import { browseMetadata } from '@/lib/browseCopy';
import LocalizedCatalog from '@/components/seo/LocalizedCatalog';
import { languagePath } from '@/lib/locales';
import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import BrandCollectionPageClient from '@/components/next-pages/BrandCollectionPageClient';
import { loadCollectionPageProducts } from '@/lib/seoProductLinks';
import { collectionDescription, getBrandCollection, relatedCollections } from '@/lib/brandCollectionRegistry';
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

  const inventory = await loadCollectionPageProducts(route, locale);
  const name = route.collection.name;
  const description = collectionDescription(route.collection, locale);
  const guideOnly = inventory.cards?.length === 0 && !inventory.links?.length;
  if (locale !== 'de') return localizedMetadata({
    locale, path: route.pathPrefix + '/' + slug, ...browseMetadata(locale, route.brandName + ' ' + name, guideOnly, description),
    index: inventory.cards === null || inventory.cards.length > 0, image: route.collection.image,
  });
  const title = guideOnly ? `${route.brandName} ${name} – Modellführer` : locale === 'cs' ? `Hodinky ${route.brandName} ${name}` : locale === 'de'
    ? `${route.brandName} ${name} kaufen`
    : `Buy ${route.brandName} ${name} Watches`;

  return localizedMetadata({
    locale,
    path: `${route.pathPrefix}/${slug}`,
    title,
    index: inventory.cards === null || inventory.cards.length > 0,
    description: guideOnly ? `Aktuell keine Angebote für ${route.brandName} ${name}. ${description}` : description,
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
    permanentRedirect(languagePath(canonicalSeoSlug(seoRoute, SEO_LANDING_ROUTES), locale));
  }

  const siteUrl = getSiteUrl();
  const url = `${siteUrl}/${route.pathPrefix}/${slug}`;
  const name = `${route.brandName} ${route.collection.name}`;
  const description = collectionDescription(route.collection, locale);
  const family = relatedCollections(route);
  const guide = getSeoLandingRoute(route.collection.guideSlug);
  const navigationTitle = { en: `Explore ${name}`, de: `${name} entdecken`, cs: `Více o kolekci ${name}` }[locale];
  const inventory = await loadCollectionPageProducts(route, locale);
  const guideOnly = inventory.cards?.length === 0 && !inventory.links?.length;
  if (locale !== 'de') return <LocalizedCatalog locale={locale} slug={route.brandSlug} name={name}
    collection={route.collection} products={inventory.cards} links={inventory.links} description={description} />;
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
        { '@type': 'ListItem', position: 1, name: locale === 'cs' ? 'Úvod' : locale === 'de' ? 'Startseite' : 'Home', item: `${siteUrl}/` },
        { '@type': 'ListItem', position: 2, name: { en: 'Brands', de: 'Marken', cs: 'Značky' }[locale], item: `${siteUrl}/brands` },
        { '@type': 'ListItem', position: 3, name: route.brandName, item: `${siteUrl}/brands/${route.brandSlug}` },
        { '@type': 'ListItem', position: 4, name, item: url },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      {guideOnly ? (
        <article className="mx-auto max-w-6xl px-5 py-12 sm:px-7 md:py-16">
          <Link href={`/brands/${route.brandSlug}`} className="text-sm text-primary underline underline-offset-4">Zur Marke {route.brandName}</Link>
          <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Modellführer</p>
          <h1 className="mt-3 font-display text-4xl font-semibold text-primary md:text-5xl">{name}</h1>
          <p className="mt-5 text-lg">Für diese Modellreihe gibt es derzeit keine Angebote auf Kariv Glamour.</p>
          {description && <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{description}</p>}
          <Link className="mt-6 inline-block font-semibold text-primary underline underline-offset-4" href="/shop">Andere Uhren im Shop ansehen</Link>
        </article>
      ) : <BrandCollectionPageClient key={url} pageKey={route.pageKey} slug={slug} locale={locale} initialInventory={inventory} />}
      {(family.length > 0 || guide) && (
        <nav aria-label={navigationTitle} className="mx-auto max-w-6xl px-5 pb-10 sm:px-7">
          <h2 className="mb-3 text-sm font-semibold text-foreground">{navigationTitle}</h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-primary underline underline-offset-4">
            {family.map((item) => (
              <li key={item.slug}><Link href={`/${route.pathPrefix}/${item.slug}`}>{route.brandName} {item.name}</Link></li>
            ))}
            {guide && (
              <li><Link href={`/${canonicalSeoSlug(guide, SEO_LANDING_ROUTES)}`}>{localizedField(guide.pageData, 'h1', locale)}</Link></li>
            )}
          </ul>
        </nav>
      )}
    </>
  );
}
