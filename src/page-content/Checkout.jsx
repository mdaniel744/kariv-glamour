import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Lock } from 'lucide-react';
import LocalizedLink from '@/components/LocalizedLink';
import PurchaseDisclosures from '@/components/checkout/PurchaseDisclosures';
import ShippingCountrySelect from '@/components/checkout/ShippingCountrySelect';
import { createOrder } from '@/actions/orders';
import { getMyProfile, saveMyProfile } from '@/actions/customers';
import { useAuth } from '@/lib/AuthContext';
import { useCheckoutQuoteTime } from '@/hooks/useCheckoutQuoteTime';
import { useCart } from '@/lib/cartContext';
import { useLocalizedField } from '@/lib/localize';
import { useStorefrontPricing } from '@/lib/currencyContext';
import { productSlug } from '@/lib/slug';
import { canOrderWatch } from '@/lib/productMerchant';
import { readPurchasePolicy } from '@/lib/purchasePolicyUi';
import { currentPaymentDeadline, getCheckoutQuote } from '@/lib/checkoutTerms';
import { trackCheckoutOrderCreated } from '@/lib/googleAdsTag';
import { getCheckoutAttempt, forgetCheckoutAttempt } from '@/lib/checkoutAttempt';
import { formatShippingEstimate, getShippingAddressError, getShippingCountryCode } from '@/lib/shipping';

const emptyAddress = { fullName: '', street: '', city: '', postalCode: '', country: '', phone: '' };
const inputStyle = 'mt-1 block w-full rounded-sm border border-border bg-card px-3 py-3 text-sm text-foreground focus:border-primary';

function AddressField({ field, section, label, value, onChange, autoComplete, required = true }) {
  return (
    <label className="block text-sm">
      {label}
      <input name={section + '-' + field} value={value} required={required}
        autoComplete={section + ' ' + autoComplete} maxLength={field === 'phone' ? 40 : 200}
        type={field === 'phone' ? 'tel' : 'text'} onChange={e => onChange(e.target.value)} className={inputStyle} />
    </label>
  );
}

function AddressFields({ address, update, section }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[
        ['fullName', 'name'], ['street', 'street-address'], ['postalCode', 'postal-code'], ['city', 'address-level2'],
        ...(section === 'billing' ? [['country', 'country-name']] : []), ['phone', 'tel'],
      ].map(([field, autoComplete]) => <AddressField key={field} field={field} section={section}
        label={t('pages.checkout.' + (field === 'phone' ? 'optionalPhone' : field === 'country' ? 'billingCountry' : field))}
        value={address[field]} autoComplete={autoComplete} required={field !== 'phone'}
        onChange={value => update(current => ({ ...current, [field]: value }))} />)}
    </div>
  );
}

export default function Checkout({ id, initialProduct: product, destination = 'DE' }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { locale, getPricing, formatMoney: formatPrice } = useStorefrontPricing();
  const { user } = useAuth();
  const { removeFromCart } = useCart();
  const { localize } = useLocalizedField();
  const [email, setEmail] = useState('');
  const [shipping, setShipping] = useState({ ...emptyAddress, country: destination });
  const [billing, setBilling] = useState(emptyAddress);
  const [separateBilling, setSeparateBilling] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [revisedPricing, setRevisedPricing] = useState(null);
  const [checkoutError, setCheckoutError] = useState('');
  const attempt = useRef(null);
  const busy = useRef(false);
  const [linkStatus, setLinkStatus] = useState('');
  const orderedAt = useCheckoutQuoteTime();

  useEffect(() => {
    if (!user) return;
    let active = true;
    setEmail(current => current || user.email || '');
    getMyProfile().then(profile => {
      if (!active) return;
      const saved = {
        fullName: user.full_name || '', street: profile.streetAddress || '', city: profile.city || '',
        postalCode: profile.postalCode || '', country: profile.country || '', phone: profile.phoneNumber || '',
      };
      const fillBlanks = (current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, value || saved[key]]));
      setBilling(fillBlanks);
      setShipping(current => getShippingCountryCode(saved.country) === current.country ? fillBlanks(current) : current);
    }).catch(() => { /* Guest and manual address entry remain available. */ });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!result?.order) return;
    const trackPurchase = () => trackCheckoutOrderCreated(result.order);
    trackPurchase();
    window.addEventListener('kariv:ads-consent-granted', trackPurchase);
    return () => window.removeEventListener('kariv:ads-consent-granted', trackPurchase);
  }, [result]);

  if (!product) return <p className="mx-auto max-w-2xl px-6 py-20">{t('pages.checkout.productNotFound')}</p>;

  const pricing = revisedPricing?.locale === locale ? revisedPricing.value : getPricing(product || {});
  const purchasePolicy = readPurchasePolicy(product);
  const quote = getCheckoutQuote({ amount: pricing.price, currency: pricing.currency, country: shipping.country, orderedAt });
  const availableToPurchase = canOrderWatch(product, purchasePolicy) && pricing.currency === 'EUR' && quote.total != null;
  const billingDetails = separateBilling ? billing : shipping;
  const contactEmail = (user?.email || email).trim();
  const shippingError = getShippingAddressError(shipping);
  const canSubmit = () => {
    if (!availableToPurchase) return false;
    return agreed && !shippingError && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) &&
      ['fullName', 'street', 'city', 'postalCode', 'country'].every(key => billingDetails[key]?.trim());
  };

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit() || submitting) return;
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    setCheckoutError('');
    try {
      attempt.current = getCheckoutAttempt(id, user?.id, attempt.current);
      const { idempotencyKey, guestAccessKey } = attempt.current;
      const response = await createOrder({
        productId: id, email: contactEmail, shippingDetails: shipping, billingDetails, idempotencyKey,
        ...(guestAccessKey ? { guestAccessKey } : {}), locale,
        expectedPrice: quote.total, expectedCurrency: 'EUR',
        expectedPurchaseRoute: 'escrow', expectedSellerKey: `dealer:${purchasePolicy.dealerId}`,
      });
      if (response.ok) {
        setResult({ order: response.order, guestOrderPath: response.guestOrderPath, confirmationEmailSent: response.confirmationEmailSent === true });
        forgetCheckoutAttempt(attempt.current);
        removeFromCart(id);
        if (user) saveMyProfile({ streetAddress: billingDetails.street, city: billingDetails.city,
          postalCode: billingDetails.postalCode, country: billingDetails.country, phoneNumber: billingDetails.phone
        }).catch(() => { /* Profile preferences cannot affect a confirmed order. */ });
      } else {
        if (response.code === 'PRICE_CHANGED' && response.pricing) {
          setRevisedPricing({ locale, value: response.pricing });
          setAgreed(false);
        }
        if (response.code === 'PURCHASE_ROUTE_CHANGED' || response.code === 'MANUAL_REVIEW_REQUIRED') {
          setAgreed(false);
          router.refresh();
        }
        setCheckoutError(response.error || t('pages.checkout.orderFailed'));
      }
    } catch {
      setCheckoutError(t('pages.checkout.orderFailed'));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  if (result) {
    const { order, guestOrderPath, confirmationEmailSent } = result;
    const deadline = currentPaymentDeadline(order, orderedAt ?? Date.now());
    const confirmedDelivery = formatShippingEstimate(order.shippingDetails?.deliveryEstimate, locale);
    return <section className="mx-auto max-w-2xl space-y-6 px-6 py-16">
      <Check className="text-primary" size={30} />
      <h1 className="font-display text-3xl">{t('pages.checkout.orderConfirmed')}</h1>
      {deadline && <p>{t('pages.checkout.orderReceived')}</p>}
      {!deadline && order.purchaseStatus === 'awaiting_payment' && locale === 'de' && <p>Bitte überweisen Sie vorerst keinen Betrag. Prüfen Sie den Zahlungsstatus in Ihren Bestelldetails oder wenden Sie sich an den Kundenservice.</p>}
      {confirmationEmailSent && <p className="text-sm">{t('pages.checkout.emailSent', { email: order.customerEmail })}</p>}
      <dl className="space-y-3 border border-border p-5 text-sm">
        <div className="flex justify-between gap-4"><dt>{t('pages.checkout.orderRef')}</dt><dd>{order.orderReference || order.escrowReference}</dd></div>
        <div className="flex justify-between gap-4"><dt>{t('pages.checkout.total')}</dt><dd>{formatPrice(order.totalAmount, order.currency)}</dd></div>
        {confirmedDelivery && <div className="flex justify-between gap-4"><dt>{t('pages.checkout.estimatedDelivery')}</dt><dd>{confirmedDelivery}</dd></div>}
      </dl>
      {deadline && <section className="space-y-3 border border-primary/40 bg-card p-5">
        <h2 className="font-display text-xl">{t('pages.checkout.transferDetails')}</h2>
        {locale === 'de' && <p>{t('pages.checkout.reservedUntil', { deadline })}</p>}
        <p className="whitespace-pre-line break-words text-sm">{order.sellerPaymentInstructions}</p>
        <p className="text-sm font-medium">{t('pages.checkout.total')} · {formatPrice(order.totalAmount, order.currency)}</p>
        <p className="break-all text-sm"><strong>{t('pages.checkout.transferReference')}</strong> · {order.orderReference || order.escrowReference}</p>
      </section>}
      {guestOrderPath ? <div className="space-y-3">
        <p className="text-sm">{t('pages.checkout.privateReceiptHint')}</p>
        <a className="inline-block bg-primary px-5 py-3 text-primary-foreground" href={guestOrderPath.split('#')[0]} rel="noreferrer">{t('pages.checkout.openReceipt')}</a>
        <button className="ml-4 text-sm underline" onClick={async () => {
          const url = new URL(guestOrderPath, window.location.origin).href;
          try {
            await navigator.clipboard.writeText(url);
            setLinkStatus('copied');
          } catch {
            const download = document.createElement('a');
            const objectUrl = URL.createObjectURL(new Blob([url], { type: 'text/plain;charset=utf-8' }));
            download.href = objectUrl;
            download.download = 'Kariv-' + (order.orderReference || order.escrowReference) + '.txt';
            download.click();
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
            setLinkStatus('saved');
          }
        }}>{t('pages.checkout.copyReceipt')}</button>
        {linkStatus && <p role="status" className="text-sm">{t('pages.checkout.' + linkStatus)}</p>}
        <p><LocalizedLink to="/register" className="text-sm underline">{t('pages.checkout.optionalRegister')}</LocalizedLink></p>
      </div> : <LocalizedLink to={`/portal/orders/${order.id}`} className="inline-block bg-primary px-5 py-3 text-primary-foreground">{t('pages.checkout.openOrderDetails')}</LocalizedLink>}
      <LocalizedLink to="/shop" className="block text-sm underline">{t('pages.checkout.continueShopping')}</LocalizedLink>
    </section>;
  }

  const priceLabel = pricing.price != null && pricing.currency ? formatPrice(pricing.price, pricing.currency) : t('common:priceUnavailable');
  if (!availableToPurchase) return (
    <section className="mx-auto max-w-2xl space-y-5 px-6 py-16">
      <h1 className="font-display text-3xl">{t('common:currentlyUnavailable')}</h1>
      <p>{localize(product, 'productTitle')}</p>
      <LocalizedLink to={`/product/${productSlug(product)}`} className="block underline">{t('pages.checkout.backToProduct')}</LocalizedLink>
      <LocalizedLink to="/shop" className="block underline">{t('pages.cart.continueShopping')}</LocalizedLink>
    </section>
  );
  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <LocalizedLink to={`/product/${productSlug(product)}`} className="inline-flex items-center gap-2 text-xs text-muted-foreground"><ArrowLeft size={14} />{t('pages.checkout.backToProduct')}</LocalizedLink>
      <h1 className="mt-4 font-display text-3xl md:text-4xl">{t('pages.checkout.protectedCheckoutTitle')}</h1>
      {!user && <p className="mt-2 text-sm text-muted-foreground">{t('pages.checkout.guestWelcome')}</p>}
      <form onSubmit={handleSubmit} className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_minmax(22rem,0.7fr)]">
        <div className="space-y-8">
          <label className="block text-sm">{t('pages.checkout.contactEmail')}
            <input type="email" name="email" autoComplete="email" required maxLength={254} className={inputStyle}
              readOnly={!!user?.email} value={user?.email || email} onChange={event => setEmail(event.target.value)} />
          </label>
          <fieldset className="space-y-4">
            <legend className="mb-2 font-display text-xl">{t('pages.checkout.deliveryAddress')}</legend>
            <ShippingCountrySelect value={shipping.country} locale={locale} onChange={country => {
              setShipping(current => ({ ...current, country })); setAgreed(false);
            }} />
            <AddressFields address={shipping} update={setShipping} section="shipping" />
            {shippingError === 'invalidGermanPostalCode' && <p className="text-sm text-destructive">{t('pages.checkout.germanPostalCodeHint')}</p>}
          </fieldset>
          <fieldset className="space-y-4">
            <legend className="mb-2 font-display text-xl">{t('pages.checkout.billingAddress')}</legend>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="accent-primary" checked={!separateBilling} onChange={e => setSeparateBilling(!e.target.checked)} />{t('pages.checkout.billingSameAsShipping')}</label>
            {separateBilling && <AddressFields address={billing} update={setBilling} section="billing" />}
          </fieldset>
        </div>
        <section className="space-y-5 border border-border bg-card p-5 md:p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-xl">{t('pages.checkout.orderSummary')}</h2>
          <div className="flex gap-4 border-b border-border pb-4">
            {product.featuredImage && <img src={product.featuredImage} alt={localize(product, 'productTitle')} className="size-20 object-cover" />}
            <div className="min-w-0 text-sm">
              <LocalizedLink to={`/product/${productSlug(product)}`} className="font-medium">{localize(product, 'productTitle')}</LocalizedLink>
              <p>{priceLabel}</p>
              {purchasePolicy.sellerName && <LocalizedLink to={`/dealer-profile/${encodeURIComponent(purchasePolicy.dealerId)}`} className="text-xs text-muted-foreground">{t('pages.productDetail.soldByDealer', { seller: purchasePolicy.sellerName })}</LocalizedLink>}
            </div>
          </div>
          <PurchaseDisclosures amount={pricing.price} currency={pricing.currency} country={shipping.country} orderedAt={orderedAt}
            locale={locale} paymentAvailable={availableToPurchase} />
          <p className="text-xs text-muted-foreground">{shipping.country === 'DE' && t('pages.checkout.returnPostage')}{' '}<LocalizedLink to="/legal/returns-refund-policy" className="underline">{t('pages.checkout.returnsPolicyLink')}</LocalizedLink></p>
          <label className="flex items-start gap-3 text-xs">
            <input type="checkbox" required checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>{t('pages.checkout.termsAgree')} <LocalizedLink to="/legal/terms-and-conditions" className="underline">{t('pages.checkout.termsLink')}</LocalizedLink>{' '}{t('pages.checkout.termsAgreeEnd')}</span>
          </label>
          {checkoutError && <p role="alert" className="text-sm text-destructive">{checkoutError}</p>}
          <button type="submit" disabled={!canSubmit() || submitting}
            className="flex w-full items-center justify-center gap-2 bg-primary p-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
            <Lock size={15} />{t(submitting ? 'pages.checkout.processing' : 'pages.checkout.submitPaidOrder')}
          </button>
        </section>
      </form>
    </div>
  );
}
