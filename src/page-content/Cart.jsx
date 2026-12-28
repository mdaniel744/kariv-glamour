import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ShoppingBag, Trash2 } from 'lucide-react';
import LocalizedLink from '@/components/LocalizedLink';
import PurchaseDisclosures from '@/components/checkout/PurchaseDisclosures';
import ShippingCountrySelect from '@/components/checkout/ShippingCountrySelect';
import { useCart } from '@/lib/cartContext';
import { useLocalizedField } from '@/lib/localize';
import { useStorefrontPricing } from '@/lib/currencyContext';
import { canOrderWatch, canRequestWatch } from '@/lib/productMerchant';
import { readPurchasePolicy } from '@/lib/purchasePolicyUi';
import { getCheckoutQuote } from '@/lib/checkoutTerms';
import { readCartListings } from '@/actions/cart';
import { useSEO } from '@/hooks/useSEO';
import { useCheckoutQuoteTime } from '@/hooks/useCheckoutQuoteTime';
import { productSlug } from '@/lib/slug';

export default function Cart() {
  const { t } = useTranslation();
  const { cartItems: savedItems, cartRestored, removeFromCart, clearCart } = useCart();
  const { getPricing, formatMoney, locale } = useStorefrontPricing();
  const { localize } = useLocalizedField();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [country, setCountry] = useState('DE');
  const orderedAt = useCheckoutQuoteTime();
  useSEO({ title: t('common:seo.cart.title'), description: t('common:seo.cart.description'), noindex: true });

  useEffect(() => {
    if (!cartRestored) return;
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(false);
      const ids = savedItems.map(item => item.productId);
      const rows = new Map();
      for (let start = 0; start < ids.length; start += 24) {
        for (const item of await readCartListings(ids.slice(start, start + 24))) rows.set(item.id, item);
      }
      if (active) setListings(ids.map(id => rows.get(id) || { id }));
    }
    load().catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [savedItems, cartRestored, retry]);

  const list = listings.map(item => {
    const pricing = getPricing(item);
    const policy = readPurchasePolicy(item);
    const quote = getCheckoutQuote({ amount: pricing.price, currency: pricing.currency, country, orderedAt });
    const payable = canOrderWatch(item, policy) && quote.total != null;
    const canRequest = locale === 'de' && canRequestWatch(item, policy) && quote.total != null;
    return { item, pricing, policy, payable, canRequest, selectable: payable || canRequest };
  });
  const orderable = list.filter(row => row.selectable);
  const selected = orderable.find(({ item }) => item.id === selectedId) || orderable[0];
  const subtotals = new Map();
  for (const { pricing } of orderable) {
    subtotals.set(pricing.currency, (subtotals.get(pricing.currency) || 0) + Math.round(pricing.price * 100));
  }

  if (loading || !cartRestored) return <div role="status" className="min-h-64 grid place-items-center">{t('common:loading')}</div>;
  if (loadError) return <div role="alert" className="max-w-2xl mx-auto px-6 py-20">
    <p>{t('pages.cart.refreshError')}</p>
    <button className="mt-4 underline" onClick={() => setRetry(value => value + 1)}>{t('common:retry')}</button>
  </div>;
  if (!list.length) return (
    <div className="max-w-7xl mx-auto px-6 py-20 text-center">
      <ShoppingBag size={48} className="text-muted-foreground/30 mx-auto mb-6" />
      <h1 className="font-display text-3xl mb-3">{t('pages.cart.emptyTitle')}</h1>
      <p className="text-sm text-muted-foreground mb-8">{t('pages.cart.emptyDesc')}</p>
      <LocalizedLink to="/shop" className="inline-block bg-primary text-primary-foreground px-8 py-4">{t('pages.cart.continueShopping')}</LocalizedLink>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-6 py-12 md:py-20">
      <div className="flex items-center justify-between gap-4 mb-8">
        <h1 className="font-display text-3xl md:text-4xl">{t('pages.cart.title')}</h1>
        <button onClick={clearCart} className="text-xs text-muted-foreground hover:text-destructive">{t('pages.cart.clearAll')}</button>
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_minmax(22rem,0.65fr)] lg:gap-12">
        <section aria-label={t('pages.cart.title')}>
          {orderable.length > 1 && <p className="mb-5 text-sm text-muted-foreground">{t('pages.cart.selectWatch')}</p>}
          {list.map(({ item, pricing, policy, selectable, canRequest }) => (
            <article key={item.id} className="flex gap-4 border-b border-border py-5">
              {selectable && orderable.length > 1 && <input type="radio" name="watch-for-checkout" checked={selected.item.id === item.id}
                aria-label={localize(item, 'productTitle') || t('common:currentlyUnavailable')}
                className="accent-primary" onChange={() => setSelectedId(item.id)} />}
              {item.featuredImage && <LocalizedLink to={`/product/${productSlug(item)}`} className="shrink-0">
                <img src={item.featuredImage} alt={localize(item, 'productTitle')} className="size-20 md:size-24 object-cover" />
              </LocalizedLink>}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-primary">{item.brand}</p>
                {item.productTitle ? <LocalizedLink to={`/product/${productSlug(item)}`} className="text-sm font-medium">{localize(item, 'productTitle')}</LocalizedLink>
                  : <p>{t('common:currentlyUnavailable')}</p>}
                {item.dealerId && <p className="text-xs text-muted-foreground"><LocalizedLink to={`/dealer-profile/${encodeURIComponent(item.dealerId)}`}>
                  {policy.sellerName ? t('pages.productDetail.soldByDealer', { seller: policy.sellerName }) : t('pages.productDetail.dealerPreview.viewProfile')}
                </LocalizedLink></p>}
                <p className="text-sm">{pricing.price != null ? formatMoney(pricing.price, pricing.currency) : t('common:priceUnavailable')}</p>
                {canRequest && <p className="text-xs text-muted-foreground">{t('pages.checkout.request.badge')}</p>}
                {item.productTitle && !selectable && <p className="text-xs text-muted-foreground">{t('common:currentlyUnavailable')}</p>}
              </div>
              <button aria-label={t('pages.cart.removeWatch')} onClick={() => removeFromCart(item.id)} className="self-start p-2 text-muted-foreground hover:text-destructive"><Trash2 size={16} /></button>
            </article>
          ))}
          {list.length > 1 && subtotals.size > 0 && <div className="flex justify-between gap-4 py-4 text-sm font-medium">
            <span>{t('pages.cart.allAvailable')}</span><span>{Array.from(subtotals, ([currency, cents]) => formatMoney(cents / 100, currency)).join(' + ')}</span>
          </div>}
          <LocalizedLink to="/shop" className="mt-5 inline-flex items-center gap-2 text-sm"><ArrowLeft size={14} />{t('pages.cart.continueShopping')}</LocalizedLink>
        </section>
        {selected && <aside className="space-y-5 border border-border bg-card p-5 md:p-6 self-start">
          <h2 className="font-display text-xl">{t(selected.canRequest ? 'pages.checkout.request.summary' : 'pages.cart.summary')}</h2>
          {list.length > 1 && <p className="text-sm">{localize(selected.item, 'productTitle') || t('common:currentlyUnavailable')}</p>}
          <ShippingCountrySelect value={country} onChange={setCountry} locale={locale} />
          <PurchaseDisclosures amount={selected.pricing.price} currency={selected.pricing.currency} country={country} orderedAt={orderedAt}
            locale={locale} paymentAvailable={selected.payable} availabilityRequest={selected.canRequest} />
          <LocalizedLink to={`/checkout/${selected.item.id}?destination=${country}`}
            className="block w-full bg-primary text-primary-foreground p-4 text-center text-sm font-medium">
            {t(selected.canRequest ? 'pages.checkout.request.start' : 'pages.cart.checkout')}
          </LocalizedLink>
        </aside>}
      </div>
    </div>
  );
}
