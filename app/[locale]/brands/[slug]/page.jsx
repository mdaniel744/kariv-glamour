import { browseMetadata } from '@/lib/browseCopy';
import LocalizedCatalog from '@/components/seo/LocalizedCatalog';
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

function brandDescription(brand, name, guideOnly = false) {
  if (guideOnly) return `Derzeit gibt es auf Kariv Glamour keine Angebote für Uhren von ${name}. Entdecken Sie die Modellreihen im unabhängigen Markenführer.`;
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
  const guideOnly = availableLocales.length === 0;
  if (locale !== 'de') return localizedMetadata({
    locale, path: 'brands/' + slug, availableLocales, index: availableLocales.includes(locale),
    ...browseMetadata(locale, name, guideOnly, brand?.['seoDescription_' + locale]),
    image: brand?.heroImage || staticBrand?.heroImage,
  });
  const title = guideOnly ? `${name} Uhren – Markenführer` : germanEditorialField(brand, 'seoTitle')
    || (locale === 'cs' ? `Hodinky ${name}` : locale === 'de' ? `${name} Uhren kaufen` : `Buy ${name} Watches`);
  const description = brandDescription(brand, name, guideOnly);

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
  if (locale !== 'de') return <LocalizedCatalog locale={locale} name={name} slug={slug}
    products={data.products?.map(brandCatalogProduct)} description={data.brand?.['seoDescription_' + locale]} />;
  const siteUrl = getSiteUrl();
  const brandUrl = `${siteUrl}/brands/${slug}`;
  // A failed inventory read still uses the client recovery path. Only a
  // complete snapshot can establish that there are no current offers.
  const guideOnly = Array.isArray(data.products) && !data.products.some(hasCurrentOffer);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': brandUrl,
      url: brandUrl,
      name: `${name} Uhren`,
      inLanguage: 'de',
      description: brandDescription(data.brand, name, guideOnly),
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
      {guideOnly ? (
        <>
          <section className="mx-auto max-w-7xl px-6 py-12 md:py-16">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Unabhängiger Markenführer</p>
            <h1 className="mt-3 font-display text-4xl font-semibold text-primary md:text-5xl">{name} Uhren</h1>
            <p className="mt-5 max-w-2xl text-lg">Derzeit gibt es auf Kariv Glamour keine Angebote für Uhren von {name}.</p>
            <a className="mt-5 inline-block font-semibold text-primary underline underline-offset-4" href="/shop">Angebote anderer Marken ansehen</a>
          </section>
          {staticBrand && <BrandDirectory slug={slug} guideOnly />}
        </>
      ) : <BrandRouteClient
        slug={slug}
        directory={staticBrand ? <BrandDirectory slug={slug} /> : null}
        brand={data.brand}
        products={data.products?.map(brandCatalogProduct) ?? null}
        collections={data.collections}
      />}
    </>
  );
}
