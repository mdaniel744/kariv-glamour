import { notFound } from 'next/navigation';
import CheckoutPageClient from '@/components/next-pages/CheckoutPageClient';
import { getProductById } from '@/lib/base44Server';
import { localizedField, localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { CurrencyProvider } from '@/lib/currencyContext';
import { getProductPurchasePolicy } from '@/lib/purchasePolicyServer';
import { publicPurchasePolicy } from '@/lib/purchasePolicyUi';
import { getShippingCountryCode } from '@/lib/shipping';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { locale, id } = await params;
  const product = await getProductById(id);
  const productName = localizedField(product, 'productTitle', locale);
  const title = { de: 'Bestellung', en: 'Checkout', cs: 'Objednávka', fr: 'Commande', es: 'Pedido' }[locale] + ' — ' + productName;

  return localizedMetadata({
    locale,
    path: `checkout/${id}`,
    title,
    description: '',
    index: false,
  });
}

export default async function CheckoutRoute({ params, searchParams }) {
  const { locale, id } = await params;
  const query = await searchParams;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();

  const product = await getProductById(id);
  if (!product?.isPublished || !product.dealerId) notFound();
  const [rawPurchasePolicy, exchangeRates] = await Promise.all([
    getProductPurchasePolicy(product),
    null,
  ]);
  const purchasePolicy = publicPurchasePolicy(rawPurchasePolicy);
  const productWithPolicy = { ...product, purchasePolicy };

  return (
    <CurrencyProvider exchangeRates={exchangeRates}>
      <CheckoutPageClient product={productWithPolicy} destination={getShippingCountryCode(query?.destination) || 'DE'} />
    </CurrencyProvider>
  );
}
