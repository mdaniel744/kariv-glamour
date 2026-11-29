import { cache } from 'react';
import { notFound } from 'next/navigation';
import ShopPageClient from '@/components/next-pages/ShopPageClient';
import enCommon from '@/locales/en/common.json';
import deCommon from '@/locales/de/common.json';
import csCommon from '@/locales/cs/common.json';
import { localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { searchShopProductsAction } from '@/actions/shopSearch';
import { buildSearchPayload, parseShopRequest, shopPath } from '@/lib/shopQuery';
import { getCzkExchangeRates } from '@/lib/exchangeRatesServer';
import { shopCardProduct } from '@/lib/shopCardProduct';

export const dynamic = 'force-dynamic';

const DICTIONARIES = {
  de: deCommon,
  en: enCommon,
  cs: csCommon,
};

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

// Share one catalogue read between the document head and product cards.
const readPage = cache(async (locale, search) => {
  const { filters, page, sort } = parseShopRequest(new URLSearchParams(search));
  const exchangeRates = locale === 'cs' ? await getCzkExchangeRates() : null;
  const results = await searchShopProductsAction(buildSearchPayload(filters, page, sort, locale, exchangeRates));
  if (results.page < page) notFound();
  return { ...results, items: results.items.map(shopCardProduct) };
});

async function shopRequest({ params, searchParams }) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const request = parseShopRequest(query);
  if (!SUPPORTED_LOCALES.includes(locale) || !request.validPage) notFound();
  return { locale, request };
}

export async function generateMetadata(props) {
  const { locale, request } = await shopRequest(props);
  const dictionary = DICTIONARIES[locale];
  const seo = dictionary.seo.shop;
  if (request.page > 1) await readPage(locale, request.search);

  return localizedMetadata({
    locale,
    path: shopPath(request.search),
    title: request.page > 1 ? `${seo.title} | ${dictionary.page} ${request.page}` : seo.title,
    description: seo.description,
    index: !request.filtered,
    availableLocales: request.filtered ? [] : SUPPORTED_LOCALES,
  });
}

export default async function LocaleShopPage(props) {
  const { locale, request } = await shopRequest(props);
  let initialResults;
  if (request.page > 1) {
    initialResults = await readPage(locale, request.search);
  } else {
    try {
      initialResults = await readPage(locale, request.search);
    } catch (error) {
      // Preserve the interactive retry on the storefront during a temporary outage.
      console.error('Unable to load the initial shop catalogue:', error.message);
      initialResults = null;
    }
  }

  return <ShopPageClient key={request.search} initialSearch={request.search} initialResults={initialResults} />;
}
