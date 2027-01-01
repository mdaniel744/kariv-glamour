import { DICTIONARIES } from '@/lib/storefrontDictionaries';
import { notFound } from 'next/navigation';
import HomePageClient from '@/components/next-pages/HomePageClient';
import { getHomeBrandMarquee, getHomeFeaturedSections } from '@/lib/base44Server';
import { getSiteUrl, safeJsonLd, localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { LOCALE_TAGS, languagePath } from '@/lib/locales';
import { COMPANY_DETAILS, getSupportPhone } from '@/lib/companyDetails';


export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const dictionary = (DICTIONARIES[locale] || DICTIONARIES.de).common;
  const seo = dictionary.seo?.home || {};

  return localizedMetadata({ locale, title: seo.title, description: seo.description });
}

export default async function LocaleHomePage({ params }) {
  const { locale } = await params;

  if (!SUPPORTED_LOCALES.includes(locale)) {
    notFound();
  }

  const [featuredSections, brands] = await Promise.all([
    getHomeFeaturedSections(locale),
    getHomeBrandMarquee(),
  ]);
  const siteUrl = getSiteUrl();
  const pageUrl = siteUrl + languagePath('/', locale);
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: 'Kariv Glamour',
      legalName: COMPANY_DETAILS.legalName,
      address: COMPANY_DETAILS.registeredAddress,
      email: COMPANY_DETAILS.email,
      identifier: { '@type': 'PropertyValue', propertyID: 'IČO', value: COMPANY_DETAILS.companyId },
      telephone: getSupportPhone()?.label,
      url: siteUrl,
      description: DICTIONARIES[locale]?.common?.seo?.home?.description,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${pageUrl}#website`,
      url: pageUrl,
      name: 'Kariv Glamour',
      publisher: { '@id': `${siteUrl}/#organization` },
      inLanguage: LOCALE_TAGS[locale],
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${siteUrl}${languagePath('shop', locale)}?search={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <HomePageClient {...featuredSections} brands={brands} />
    </>
  );
}
