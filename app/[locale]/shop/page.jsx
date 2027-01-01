import { languagePath } from '@/lib/locales';
import { DICTIONARIES } from '@/lib/storefrontDictionaries';
import { catalogOrderNotice } from '@/lib/purchasePolicyServer';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import ShopPageClient from '@/components/next-pages/ShopPageClient';
import { localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { searchShopProductsAction } from '@/actions/shopSearch';
import { buildSearchPayload, parseShopRequest, shopPath } from '@/lib/shopQuery';
import { shopCardProduct } from '@/lib/shopCardProduct';

export const dynamic = 'force-dynamic';


// Share one catalogue read between the document head and product cards.
const readPage = cache(async (locale, search) => {
  const { filters, page, sort } = parseShopRequest(new URLSearchParams(search));
  const exchangeRates = null;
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
  const dictionary = DICTIONARIES[locale].common;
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
  const notice = catalogOrderNotice(locale);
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

  const orderNotice = await notice;
  return (
    <>
      {orderNotice && (
        <p className="mx-auto max-w-7xl border-b border-border px-5 py-4 text-sm leading-relaxed">
          {orderNotice} <a href={languagePath('customer-service', locale)} className="font-medium underline underline-offset-4">{{ de: 'Kontakt', cs: 'Kontakt', en: 'Contact', fr: 'Contact', es: 'Contacto' }[locale]}</a>
        </p>
      )}
      <ShopPageClient key={request.search} initialSearch={request.search} initialResults={initialResults} />
    </>
  );
}
