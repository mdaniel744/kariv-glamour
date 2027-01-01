import { getShippingEstimate, getShippingTerms } from './shipping.js';

// Kariv's German watch prices already include standard VAT.
export const GERMAN_VAT_RATE = 19;

// The database supplies the exact reservation end. Do not infer a fresh
// 24-hour period when the guest reopens an existing order.
export function currentPaymentDeadline(order, now = Date.now(), locale = 'de-DE') {
  const deadline = Date.parse(order?.reservationExpiresAt);
  if (!order?.sellerPaymentInstructions || order.purchaseStatus !== 'awaiting_payment' ||
    !Number.isFinite(deadline) || deadline <= now) return '';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin',
  }).format(deadline);
}

export function getCheckoutQuote({ amount, currency, country, orderedAt } = {}) {
  const shipping = orderedAt == null ? getShippingTerms(country) : getShippingEstimate(country, orderedAt);
  const validPrice = Number.isFinite(amount) && amount > 0 && typeof currency === 'string' && /^[A-Z]{3}$/.test(currency);
  const grossCents = validPrice ? Math.round(amount * 100) : null;
  const netCents = grossCents != null && currency === 'EUR'
    ? Math.round(grossCents * 100 / (100 + GERMAN_VAT_RATE)) : null;
  const subtotal = grossCents != null ? grossCents / 100 : null;
  const shippingCost = shipping?.shippingCost ?? null;
  const protectionFee = 0;

  return {
    subtotal, currency: validPrice ? currency : null,
    netAmount: netCents == null ? null : netCents / 100,
    vatAmount: netCents == null ? null : (grossCents - netCents) / 100,
    shipping, shippingCost, protectionFee,
    total: netCents != null && shippingCost != null ? subtotal + shippingCost + protectionFee : null,
  };
}
