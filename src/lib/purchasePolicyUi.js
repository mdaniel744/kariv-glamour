const PURCHASE_ROUTES = new Set(['escrow', 'manual_review', 'invoice_order']);
const PUBLIC_POLICY_FIELDS = [
  'sellerType',
  'dealerId',
  'sellerName',
  'sellerApproved',
  'purchaseRoute',
  'buyerMayChooseProtection',
];

export function publicPurchasePolicy(policy) {
  if (!policy) return null;
  return Object.fromEntries(PUBLIC_POLICY_FIELDS.map((field) => [field, policy[field]]));
}

/**
 * Normalise the server-computed purchase policy for presentation only.
 *
 * A current dealer assignment and a server-evaluated route are required.
 */
export function readPurchasePolicy(product, locale = 'de') {
  const source = product?.purchasePolicy || {};
  // Ownership is determined only by the explicit dealer assignment. The
  // record creator may be a Kariv admin and must never be treated as seller.
  const dealerId = Object.hasOwn(product || {}, 'dealerId') ? product.dealerId : source.dealerId || null;
  const sellerType = dealerId ? 'dealer' : null;
  // Languages share the same EUR invoice terms and German delivery area. An old request must never become a purchase.
  const supported = source.purchaseRoute !== 'invoice_order' ||
    (['de', 'en', 'cs', 'fr', 'es'].includes(locale) && source.sellerApproved === true && typeof source.sellerName === 'string' && source.sellerName.trim());
  const purchaseRoute = supported && dealerId && source.dealerId === dealerId && PURCHASE_ROUTES.has(source.purchaseRoute)
    ? source.purchaseRoute
    : 'manual_review';

  return {
    sellerType,
    dealerId,
    sellerApproved: Boolean(dealerId && source.dealerId === dealerId && source.sellerApproved === true),
    sellerName: dealerId ? (source.dealerId === dealerId && source.sellerName) || product?.dealerName || '' : '',
    dealerTier: source.dealerTier || null,
    purchaseRoute,
    directEligible: false,
    escrowRequired: purchaseRoute === 'escrow',
    buyerMayChooseProtection: false,
    directLimitEur: source.directLimitEur == null ? null : Number(source.directLimitEur),
    reasonCodes: Array.isArray(source.reasonCodes) ? source.reasonCodes : [],
  };
}

export function isProtectedPurchase(policy, buyerRequestsProtection = false) {
  return policy.purchaseRoute === 'escrow' ||
    (policy.buyerMayChooseProtection && buyerRequestsProtection === true);
}

export function checkoutPath(productId, buyerRequestsProtection = false) {
  const base = `/checkout/${productId}`;
  return buyerRequestsProtection ? `${base}?protection=kariv` : base;
}
