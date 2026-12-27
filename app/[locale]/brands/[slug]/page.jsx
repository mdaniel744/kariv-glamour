import { notFound } from 'next/navigation';
import BrandDirectory from '@/components/seo/BrandDirectory';
import BrandRouteClient from '@/components/next-pages/BrandRouteClient';
import { getBrandPageData } from '@/lib/base44Server';
import { BRAND_DATA } from '@/lib/constants';
import { brandCatalogProduct } from '@/lib/brandCatalogProduct';
import { germanEditorialField, hasCurrentOffer, indexableBrandLocales } from '@/lib/contentIndexing';
import {
  getSiteUrl,
  localizedField,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

function staticBrandForSlug(slug) {
  return BRAND_DATA.find((brand) => brand.slug === slug) || null;
}

function brandDescription(brand, name) {
  return germanEditorialField(brand, 'seoDescription') || germanEditorialField(brand, 'shortDescription')
    || `Vergleichen Sie Angebote für ${name} Uhren, Zustand und Verkäuferangaben auf Kariv Glamour. Unabhängiger Marktplatz ohne Verbindung zum Hersteller.`;
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) return {};

  const staticBrand = staticBrandForSlug(slug);
  const { brand, products } = await getBrandPageData(slug, staticBrand?.name, locale);
  const availableLocales = products === null || products.some(hasCurrentOffer) ? SUPPORTED_LOCALES : [];
  const name = localizedField(brand, 'brandName', locale) || staticBrand?.name || slug;
  const title = germanEditorialField(brand, 'seoTitle')
    || (locale === 'cs' ? `Hodinky ${name}` : locale === 'de' ? `${name} Uhren kaufen` : `Buy ${name} Watches`);
  const description = brandDescription(brand, name);

  return localizedMetadata({
    locale,
    path: `brands/${slug}`,
    availableLocales,
    index: availableLocales.includes(locale),
    title,
    description,
    image: brand?.heroImage || staticBrand?.heroImage,
  });
}

export default async function BrandPage({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();

  const staticBrand = staticBrandForSlug(slug);
  const data = await getBrandPageData(slug, staticBrand?.name, locale);
  if (!staticBrand && !data.brand) notFound();
  if (!staticBrand && data.products !== null && !indexableBrandLocales(data.brand, Boolean(data.products?.length)).includes(locale)) {
    notFound();
  }

  const name = localizedField(data.brand, 'brandName', locale) || staticBrand?.name || slug;
  const siteUrl = getSiteUrl();
  const brandUrl = `${siteUrl}/brands/${slug}`;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': brandUrl,
      url: brandUrl,
      name: `${name} Uhren`,
      inLanguage: 'de',
      description: brandDescription(data.brand, name),
      about: { '@type': 'Brand', name },
      publisher: { '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: 'Kariv Glamour', url: siteUrl },
      isPartOf: { '@id': `${siteUrl}/#website` },
      breadcrumb: { '@id': `${brandUrl}#breadcrumb` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      '@id': `${brandUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${siteUrl}/` },
        { '@type': 'ListItem', position: 2, name: 'Marken', item: `${siteUrl}/brands` },
        { '@type': 'ListItem', position: 3, name, item: brandUrl },
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <BrandRouteClient
        slug={slug}
        directory={staticBrand ? <BrandDirectory slug={slug} /> : null}
        brand={data.brand}
        products={data.products?.map(brandCatalogProduct) ?? null}
        collections={data.collections}
      />
    </>
  );
}
