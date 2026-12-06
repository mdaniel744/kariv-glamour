import 'server-only';
import { isSupabaseAdminConfigured, supabaseAdmin } from './supabaseAdmin.js';
import { STORE_ID } from './supabaseData.js';
import { loadVerifiedMarketplaceDealers, resolveListingDealerId } from './marketplaceDealers.js';
import { loadIdentities } from './orderIdentities.js';
import { getCzkExchangeRates } from './exchangeRatesServer.js';
import { convertSourceValueToEur, evaluatePurchasePolicy } from './purchasePolicy.js';

function currentSourcePrice(product = {}) {
  const regular = Number(product.price);
  const proposedSale = Number(product.sale_price ?? product.salePrice);
  if (!(regular > 0) || !Number.isFinite(regular)) return null;
  return Number.isFinite(proposedSale) && proposedSale > 0 && proposedSale < regular ? proposedSale : regular;
}

export async function loadDealerCommerceAssessment(dealerId) {
  if (!dealerId || !isSupabaseAdminConfigured || !supabaseAdmin) return null;

  const [dealers, identities] = await Promise.all([
    loadVerifiedMarketplaceDealers(supabaseAdmin, STORE_ID, [dealerId]).catch(() => new Map()),
    loadIdentities([dealerId]).catch(() => new Map()),
  ]);
  const application = dealers.get(dealerId);
  const identity = identities.get(dealerId);

  return {
    dealerId,
    sellerName: application?.company_name || identity?.fullName || 'Dealer',
    approvedApplication: Boolean(application),
    sellerApproved: Boolean(application),
    policyRevision: 0,
    applicationApprovedAt: application?.reviewed_at || application?.created_at || null,
  };
}

// Accepts a product id or an already-loaded product row/shaped product. The
// buyer may request protection, but cannot select a route: the server always
// recomputes that route from current catalogue and dealer data.
export async function getProductPurchasePolicy(productOrId, { buyerRequestsProtection = false } = {}) {
  let product = productOrId;
  if (typeof productOrId === 'string') {
    if (!isSupabaseAdminConfigured || !supabaseAdmin) return null;
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .eq('store_id', STORE_ID)
      .eq('id', productOrId)
      .maybeSingle();
    if (error || !data) return null;
    product = data;
  }
  if (!product) return null;

  const dealerId = resolveListingDealerId(product);
  const sourcePrice = currentSourcePrice(product);
  const sourceCurrency = String(product.currency || 'EUR').trim().toUpperCase();
  if (!dealerId) {
    return evaluatePurchasePolicy({
      sourceValueEur: sourceCurrency === 'EUR' ? sourcePrice : null,
    });
  }
  if (!isSupabaseAdminConfigured || !supabaseAdmin) {
    // Public pages must not crash in environments where the service-role
    // connection is intentionally unavailable. Unknown dealer approval is a
    // manual-review state; it must never silently become direct or protected.
    return evaluatePurchasePolicy({
      dealerId,
      sellerName: product.dealer_name || product.dealerName || 'Dealer',
      sellerApproved: false,
      sourceValueEur: sourceCurrency === 'EUR' ? sourcePrice : null,
    });
  }

  const [assessment, exchangeRates] = await Promise.all([
    loadDealerCommerceAssessment(dealerId),
    sourceCurrency === 'EUR' ? Promise.resolve(null) : getCzkExchangeRates(),
  ]);
  const sourceValueEur = convertSourceValueToEur(sourcePrice, sourceCurrency, exchangeRates);
  // The RPC returns only a dealer identifier and an opaque payout revision.
  // Missing payout details must not produce a purchasable Google landing page.
  let payoutRevision = null;
  if (assessment?.sellerApproved) {
    try {
      const { data, error } = await supabaseAdmin.rpc('kariv_checkout_ready_dealers', { p_store_id: STORE_ID })
        .eq('dealer_user_id', dealerId).maybeSingle();
      if (!error && data?.policy_revision > 0) payoutRevision = data.policy_revision;
    } catch {
      // The listing remains visible when payment readiness cannot be checked.
    }
  }
  const policy = evaluatePurchasePolicy({
    ...assessment,
    dealerId,
    sourceValueEur,
    buyerRequestsProtection: buyerRequestsProtection === true,
  });
  if (assessment?.sellerApproved && payoutRevision == null) {
    return { ...policy, purchaseRoute: 'manual_review', directEligible: false, reasonCodes: ['payout_unavailable'] };
  }
  return {
    ...policy,
    policyRevision: payoutRevision,
  };
}
