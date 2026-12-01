const PURCHASE_ROUTES = new Set(['dealer_direct', 'escrow', 'manual_review']);
const PUBLIC_POLICY_FIELDS = [
  'sellerType',
  'dealerId',
  'sellerName',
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
export function readPurchasePolicy(product) {
  const source = product?.purchasePolicy || {};
  // Ownership is determined only by the explicit dealer assignment. The
  // record creator may be a Kariv admin and must never be treated as seller.
  const dealerId = Object.hasOwn(product || {}, 'dealerId') ? product.dealerId : source.dealerId || null;
  const sellerType = dealerId ? 'dealer' : null;
  const purchaseRoute = dealerId && source.dealerId === dealerId && PURCHASE_ROUTES.has(source.purchaseRoute)
    ? source.purchaseRoute
    : 'manual_review';

  return {
    sellerType,
    dealerId,
    sellerName: dealerId ? (source.dealerId === dealerId && source.sellerName) || product?.dealerName || '' : '',
    dealerTier: source.dealerTier || null,
    purchaseRoute,
    directEligible: purchaseRoute === 'dealer_direct' && source.directEligible === true,
    escrowRequired: purchaseRoute === 'escrow',
    buyerMayChooseProtection:
      sellerType === 'dealer' &&
      purchaseRoute === 'dealer_direct' &&
      source.buyerMayChooseProtection === true,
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
