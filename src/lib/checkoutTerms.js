import { getShippingEstimate, getShippingTerms } from './shipping.js';

// Marketplace prices shown to consumers are final prices. Dealer tax treatment
// is not recorded per listing, so a separately itemised VAT amount cannot be
// inferred from the price of a particular watch.
export function getCheckoutQuote({ amount, currency, country, orderedAt } = {}) {
  const shipping = orderedAt == null ? getShippingTerms(country) : getShippingEstimate(country, orderedAt);
  const validPrice = Number.isFinite(amount) && amount > 0 && typeof currency === 'string' && /^[A-Z]{3}$/.test(currency);
  const subtotal = validPrice ? amount : null;
  const shippingCost = shipping?.shippingCost ?? null;
  const protectionFee = 0;
  const additionalTax = 0;

  return {
    subtotal, currency: validPrice ? currency : null,
    shipping, shippingCost, protectionFee, additionalTax,
    total: subtotal != null && currency === 'EUR' && shippingCost != null ? subtotal + shippingCost + protectionFee + additionalTax : null,
  };
}
