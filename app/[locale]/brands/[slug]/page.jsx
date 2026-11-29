import { notFound } from 'next/navigation';
import BrandRouteClient from '@/components/next-pages/BrandRouteClient';
import { getBrandBySlug, getBrandPageData } from '@/lib/base44Server';
import { BRAND_DATA } from '@/lib/constants';
import { brandCatalogProduct } from '@/lib/brandCatalogProduct';
import { indexableBrandLocales } from '@/lib/contentIndexing';
import {
  getSiteUrl,
  localizedArray,
  localizedField,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export const revalidate = 900;

function staticBrandForSlug(slug) {
  return BRAND_DATA.find((brand) => brand.slug === slug) || null;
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
  const title =
    (locale === 'cs' && (brand?.seoTitle_cs || `Hodinky ${name}`)) ||
    localizedField(brand, 'seoTitle', locale) ||
    (locale === 'de' ? `${name} Uhren kaufen` : `Buy ${name} Watches`);
  const description =
    (locale === 'cs' && (brand?.seoDescription_cs || brand?.shortDescription_cs || fallbackDescription(name, locale))) ||
    localizedField(brand, 'seoDescription', locale) ||
    localizedField(brand, 'shortDescription', locale) ||
    fallbackDescription(name, locale);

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
  const faqs = locale === 'cs' && !data.brand?.faqs_cs ? [] : localizedArray(data.brand, 'faqs', locale);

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
    ...(faqs.length > 0
      ? [{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        }]
      : []),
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
