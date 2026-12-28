import 'server-only';
import { isSupabaseAdminConfigured, supabaseAdmin } from './supabaseAdmin.js';
import { STORE_ID } from './supabaseData.js';
import { isOfferUnderReview, loadVerifiedMarketplaceDealers, resolveListingDealerId } from './marketplaceDealers.js';
import { evaluatePurchasePolicy } from './purchasePolicy.js';

// A storefront notice only. A positive result never authorizes an individual order.
export async function catalogOrderNotice() {
  const unknown = 'Ob Sie eine Uhr online bestellen können, sehen Sie im jeweiligen Angebot.';
  if (!isSupabaseAdminConfigured || !supabaseAdmin) return unknown;
  try {
    const { data, error } = await supabaseAdmin.rpc('kariv_escrow_checkout_ready_dealers', { p_store_id: STORE_ID })
      .select('policy_revision').limit(1);
    if (error || !Array.isArray(data)) return unknown;
    if (!data.length) return 'Onlinebestellungen sind derzeit pausiert. Sie können Uhren vergleichen und Fragen an den Kundenservice senden.';
    return data[0]?.policy_revision > 0 ? '' : unknown;
  } catch {
    return unknown;
  }
}

function currentSourcePrice(product = {}) {
  const regular = Number(product.price);
  const proposedSale = Number(product.sale_price ?? product.salePrice);
  if (!(regular > 0) || !Number.isFinite(regular)) return null;
  return Number.isFinite(proposedSale) && proposedSale > 0 && proposedSale < regular ? proposedSale : regular;
}

export async function loadDealerCommerceAssessment(dealerId) {
  if (!dealerId || !isSupabaseAdminConfigured || !supabaseAdmin) return null;

  const dealers = await loadVerifiedMarketplaceDealers(supabaseAdmin, STORE_ID, [dealerId]).catch(() => new Map());
  const application = dealers.get(dealerId);

  return {
    dealerId,
    sellerName: application?.company_name?.trim() || '',
    approvedApplication: Boolean(application),
    sellerApproved: Boolean(application),
    policyRevision: 0,
    applicationApprovedAt: application?.reviewed_at || application?.created_at || null,
  };
}

// Accepts a product id or an already-loaded product. Current catalog, dealer
// approval and platform payment readiness determine the route for every buyer.
export async function getProductPurchasePolicy(productOrId) {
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
  // A stale basket or a direct order request must not bypass publication holds.
  if (isOfferUnderReview(product.id)) {
    return { ...evaluatePurchasePolicy({}), reasonCodes: ['offer_under_review'] };
  }

  const dealerId = resolveListingDealerId(product);
  const sourcePrice = currentSourcePrice(product);
  const sourceCurrency = String(product.currency || '').trim().toUpperCase();
  const sourceValueEur = sourceCurrency === 'EUR' ? sourcePrice : null;
  if (!dealerId) {
    return evaluatePurchasePolicy({
      sourceValueEur,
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
      sourceValueEur,
    });
  }

  const assessment = await loadDealerCommerceAssessment(dealerId);
  // The RPC checks the platform's verified escrow destination without returning bank details.
  let payoutRevision = null;
  if (assessment?.sellerApproved && sourceValueEur != null) {
    try {
      const { data, error } = await supabaseAdmin.rpc('kariv_escrow_checkout_ready_dealers', { p_store_id: STORE_ID })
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
    platformEscrowPaymentReady: payoutRevision != null,
  });
  return {
    ...policy,
    reasonCodes: assessment?.sellerApproved && sourceValueEur == null ? ['eur_price_required'] : policy.reasonCodes,
    policyRevision: payoutRevision,
  };
}
