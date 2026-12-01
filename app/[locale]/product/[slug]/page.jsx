import { Suspense } from 'react';
import ProductDetailPageClient from '@/components/next-pages/ProductDetailPageClient';
import { getProductBySlug } from '@/lib/base44Server';
import { getPublicProductAtRoute } from '@/lib/publicProductRoute';
import { DealerCustomerReviewsSection, ProductDealerSection, RelatedProductsSection } from '@/components/product/ProductPageSections';
import { productSlug } from '@/lib/slug';
import { listingNavigation } from '@/lib/listingNavigation';
import { buildProductMerchantSchema, productMetaDescription, productMetaTitle } from '@/lib/productMerchant';
import { isProductIndexable } from '@/lib/productIndexing';
import { applyListingEditorial } from '@/lib/listingEditorial';
import { projectListingPhotoFields } from '@/lib/listingPhotoText';
import { getCzkExchangeRates } from '@/lib/exchangeRatesServer';
import { CurrencyProvider } from '@/lib/currencyContext';
import { getProductPurchasePolicy } from '@/lib/purchasePolicyServer';
import { publicPurchasePolicy } from '@/lib/purchasePolicyUi';
import {
  getSiteUrl,
  localizedField,
  localizedMetadata,
  safeJsonLd,
  SUPPORTED_LOCALES,
} from '@/lib/seo';

export const revalidate = 300;

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) return {};

  const product = await getProductBySlug(slug);
  if (product?.isPublished !== true) {
    return localizedMetadata({
      locale,
      path: `product/${slug}`,
      title: locale === 'cs' ? 'Hodinky nebyly nalezeny' : locale === 'de' ? 'Uhr nicht gefunden' : 'Watch not found',
      description: '',
      index: false,
      availableLocales: [],
    });
  }

  const displayProduct = applyListingEditorial(product, locale);
  const title = productMetaTitle(displayProduct, locale);

  const availableLocales = SUPPORTED_LOCALES.filter((candidate) => isProductIndexable(product, candidate));
  return localizedMetadata({
    locale,
    path: `product/${productSlug(product)}`,
    title,
    description: productMetaDescription(displayProduct, locale),
    image: product.featuredImage || product.productImages?.[0],
    type: 'website',
    index: availableLocales.includes(locale),
    availableLocales,
  });
}

export default async function ProductPage({ params }) {
  const { locale, slug } = await params;
  const product = await getPublicProductAtRoute(locale, slug);
  const canonicalSlug = productSlug(product);
  const [rawPurchasePolicy, exchangeRates] = await Promise.all([
    getProductPurchasePolicy(product),
    locale === 'cs' ? getCzkExchangeRates() : Promise.resolve(null),
  ]);
  const purchasePolicy = publicPurchasePolicy(rawPurchasePolicy);
  const displayProduct = applyListingEditorial(product, locale);
  const navigation = listingNavigation(product, locale);
  const productWithPolicy = {
    ...displayProduct,
    ...projectListingPhotoFields(product, locale),
    purchasePolicy,
    brandSlug: navigation.brandSlug,
    discoveryLinks: navigation.links,
  };

  const name = localizedField(displayProduct, 'productTitle', locale);
  const siteUrl = getSiteUrl();
  const productUrl = `${siteUrl}/${locale}/product/${canonicalSlug}`;

  const jsonLd = [
    buildProductMerchantSchema(displayProduct, { locale, url: productUrl, exchangeRates, purchasePolicy: rawPurchasePolicy }),
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: locale === 'cs' ? 'Úvod' : locale === 'de' ? 'Startseite' : 'Home', item: `${siteUrl}/${locale}` },
        { '@type': 'ListItem', position: 2, name: locale === 'cs' ? 'Obchod' : 'Shop', item: `${siteUrl}/${locale}/shop` },
        ...(product.brand && navigation.brandSlug ? [{
          '@type': 'ListItem', position: 3, name: product.brand, item: `${siteUrl}/${locale}/brands/${encodeURIComponent(navigation.brandSlug)}`,
        }] : []),
        { '@type': 'ListItem', position: product.brand && navigation.brandSlug ? 4 : 3, name, item: productUrl },
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <CurrencyProvider exchangeRates={exchangeRates}><ProductDetailPageClient
        key={product.id}
        product={productWithPolicy}
        dealerSlot={product.dealerId ? (
          <Suspense fallback={<div aria-busy="true" className="h-20 rounded-xl border border-border bg-card motion-safe:animate-pulse" />}>
            <ProductDealerSection product={product} />
          </Suspense>
        ) : null}
        relatedSlot={(
          <Suspense fallback={null}>
            <RelatedProductsSection product={{ ...product, brandSlug: navigation.brandSlug }} locale={locale} />
          </Suspense>
        )}
        dealerReviewSlot={product.dealerId ? (
          <Suspense fallback={null}>
            <DealerCustomerReviewsSection product={product} />
          </Suspense>
        ) : null}
      /></CurrencyProvider>
    </>
  );
}
