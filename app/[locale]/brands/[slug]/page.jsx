import { notFound } from 'next/navigation';
import BrandRouteClient from '@/components/next-pages/BrandRouteClient';
import { getBrandBySlug, getBrandPageData } from '@/lib/base44Server';
import { BRAND_DATA } from '@/lib/constants';
import { brandCatalogProduct } from '@/lib/brandCatalogProduct';
import { indexableBrandLocales } from '@/lib/contentIndexing';
import {
  getSiteUrl,
  localizedField,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export const revalidate = 900;

function staticBrandForSlug(slug) {
  return BRAND_DATA.find((brand) => brand.slug === slug) || null;
}

function brandMetadataField(brand, field, locale) {
  const translated = brand?.[`${field}_${locale}`]?.trim();
  if (translated) return translated;
  const source = brand?.[field]?.trim();
  if (!source) return '';
  const sourceLocale = brand.language?.toLowerCase().split(/[-_]/)[0];
  if (sourceLocale) return sourceLocale === locale ? source : '';
  // The legacy editor copied the first DE/EN translation into the base field.
  const copiedTranslation = SUPPORTED_LOCALES.some((other) => other !== locale && brand[`${field}_${other}`]?.trim() === source);
  return locale !== 'cs' && !copiedTranslation ? source : '';
}

function fallbackDescription(name, locale) {
  if (locale === 'cs') return `Prohlédněte si nabídky hodinek ${name} na nezávislém tržišti Kariv Glamour. Porovnejte kolekce, reference, stav a údaje o prodejci. Kariv není propojen s výrobcem.`;
  return locale === 'de'
    ? `Vergleichen Sie Angebote für ${name} Uhren, Zustand und Verkäuferangaben auf Kariv Glamour. Unabhängiger Marktplatz ohne Verbindung zum Hersteller.`
    : `Browse ${name} watch listings and compare condition and seller details on Kariv Glamour, an independent marketplace with no manufacturer affiliation.`;
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) return {};

  const staticBrand = staticBrandForSlug(slug);
  const brand = await getBrandBySlug(slug, Boolean(staticBrand));
  let availableLocales = SUPPORTED_LOCALES;
  if (!staticBrand) {
    const { products } = await getBrandPageData(slug, undefined, locale);
    const translated = indexableBrandLocales(brand, Boolean(products?.length));
    if (!products && translated.length !== SUPPORTED_LOCALES.length) throw new Error('Brand inventory temporarily unavailable');
    availableLocales = translated;
  }
  const name = localizedField(brand, 'brandName', locale) || staticBrand?.name || slug;
  const title = brandMetadataField(brand, 'seoTitle', locale)
    || (locale === 'cs' ? `Hodinky ${name}` : locale === 'de' ? `${name} Uhren kaufen` : `Buy ${name} Watches`);
  const description = brandMetadataField(brand, 'seoDescription', locale)
    || brandMetadataField(brand, 'shortDescription', locale) || fallbackDescription(name, locale);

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

  const name = localizedField(data.brand, 'brandName', locale) || staticBrand?.name || slug;
  const siteUrl = getSiteUrl();
  const brandUrl = `${siteUrl}/${locale}/brands/${slug}`;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: locale === 'cs' ? 'Úvod' : locale === 'de' ? 'Startseite' : 'Home', item: `${siteUrl}/${locale}` },
        { '@type': 'ListItem', position: 2, name: locale === 'cs' ? 'Značky' : locale === 'de' ? 'Marken' : 'Brands', item: `${siteUrl}/${locale}/brands` },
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
        brand={data.brand}
        products={data.products?.map(brandCatalogProduct) ?? null}
        collections={data.collections}
      />
    </>
  );
}
