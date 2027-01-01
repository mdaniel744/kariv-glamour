import { languagePath } from '@/lib/locales';
import Link from 'next/link';
import { researchEdition, brandHistory } from '@/lib/watchResearch/editions';
import { browseCopy } from '@/lib/browseCopy';
import ResearchSources from '@/components/guides/ResearchSources';
import MediaImage from '@/components/shared/MediaImage';
import { notFound, permanentRedirect } from 'next/navigation';
import SeoLandingRouteClient from '@/components/next-pages/SeoLandingRouteClient';
import { getSeoLandingRoute, SEO_LANDING_ROUTES } from '@/lib/brandSeoRegistry';
import BrandResearchArticle from '@/components/guides/BrandResearchArticle';
import RelatedProductLinks from '@/components/seo/RelatedProductLinks';
import { loadCommercialPage } from '@/lib/seoProductLinks';
import { canonicalSeoSlug } from '@/lib/watchResearch/articles';
import { getGuideMedia } from '@/lib/watchResearch/media';
import {
  getSiteUrl,
  localizedField,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const route = getSeoLandingRoute(slug);

  if (!route) {
    return localizedMetadata({
      locale,
      path: slug,
      title: locale === 'fr' ? 'Page introuvable' : locale === 'es' ? 'Página no encontrada' : locale === 'cs' ? 'Stránka nebyla nalezena' : locale === 'de' ? 'Seite nicht gefunden' : 'Page not found',
      description: '',
      index: false,
    });
  }

  const canonicalSlug = canonicalSeoSlug(route, SEO_LANDING_ROUTES);
  const { hasOffers, destination } = await loadCommercialPage(getSeoLandingRoute(canonicalSlug), locale);
  const article = researchEdition(route, locale);
  return localizedMetadata({
    locale,
    path: destination || canonicalSlug,
    index: hasOffers !== false,
    title: article?.title || localizedField(route.pageData, 'title', locale),
    description: route.pageData.isGuide || locale === 'fr' || locale === 'es' ? article?.excerpt : localizedField(route.pageData, 'description', locale),
    image: route.pageData.isGuide ? getGuideMedia(route, locale)?.hero.src : route.pageData.image,
    type: route.pageData.isGuide ? 'article' : 'website',
  });
}

export default async function SeoLandingPage({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();

  const route = getSeoLandingRoute(slug);
  if (!route) notFound();

  const canonicalSlug = canonicalSeoSlug(route, SEO_LANDING_ROUTES);
  const { destination, links: productLinks } = await loadCommercialPage(getSeoLandingRoute(canonicalSlug), locale);
  if (destination) permanentRedirect(languagePath(destination, locale));
  if (slug !== canonicalSlug) permanentRedirect(languagePath(canonicalSlug, locale));
  const text = browseCopy[locale];
  const siteUrl = getSiteUrl() + (locale === 'de' ? '' : '/' + locale);
  const url = `${siteUrl}/${canonicalSlug}`;
  const article = researchEdition(route, locale);
  const title = article?.title || localizedField(route.pageData, 'title', locale);
  const description = route.pageData.isGuide || locale === 'fr' || locale === 'es' ? article?.excerpt : localizedField(route.pageData, 'description', locale);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': route.pageData.isGuide ? 'Article' : 'CollectionPage',
      headline: title,
      name: title,
      description,
      url,
      inLanguage: locale,
      ...(route.pageData.isGuide ? {
        mainEntityOfPage: url,
        image: `${getSiteUrl()}${getGuideMedia(route, locale).hero.src}`,
        dateModified: article.dateModified,
        author: { '@type': 'Organization', name: 'Kariv Glamour', url: siteUrl },
        publisher: { '@type': 'Organization', name: 'Kariv Glamour', url: siteUrl },
      } : {}),
      about: {
        '@type': 'Brand',
        name: route.brandName,
      },
      isPartOf: {
        '@type': 'WebSite',
        name: 'Kariv Glamour',
        url: siteUrl,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: text.home, item: getSiteUrl() + languagePath('/', locale) },
        { '@type': 'ListItem', position: 2, name: route.pageData.isGuide ? text.guides : text.brands, item: `${siteUrl}/${route.pageData.isGuide ? 'guides' : 'brands'}` },
        { '@type': 'ListItem', position: 3, name: route.brandName, item: `${siteUrl}/brands/${route.brandSlug}` },
        { '@type': 'ListItem', position: 4, name: title, item: url },
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      {locale === 'fr' || locale === 'es' ? (
        <article className="mx-auto max-w-4xl px-6 py-12 md:py-16">
          <nav className="flex gap-4 text-sm text-primary underline">
            <Link href={languagePath('guides', locale)}>{text.guides}</Link>
            <Link href={languagePath('brands/' + route.brandSlug, locale)}>{route.brandName}</Link>
          </nav>
          <h1 className="mt-7 font-display text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
          <p className="mt-6 text-xl leading-8">{description}</p>
          {route.pageData.isGuide && <div className="relative my-8 aspect-[2/1] overflow-hidden bg-secondary">
            <MediaImage src={getGuideMedia(route, locale).hero.src} alt={title} fill sizes="(max-width: 895px) 100vw, 848px" className="object-contain" />
          </div>}
          {article.advice && <p className="my-6 leading-8">{article.advice}</p>}
          <p className="my-6 leading-8">{brandHistory(route.pageKey, locale)}</p>
          <RelatedProductLinks locale={locale} products={productLinks} />
          <Link className="inline-block bg-primary px-5 py-3 text-primary-foreground" href={languagePath('brands/' + route.brandSlug, locale)}>{text.shop} · {route.brandName}</Link>
          <ResearchSources ids={article.sources} locale={locale} />
        </article>
      ) : <>
      {!route.pageData.isGuide && <SeoLandingRouteClient pageKey={route.pageKey} slug={slug} />}
      {locale !== 'de' && <RelatedProductLinks locale={locale} products={productLinks} />}
      <BrandResearchArticle route={route} locale={locale} compact={!route.pageData.isGuide} products={productLinks} />
      </>}
    </>
  );
}
