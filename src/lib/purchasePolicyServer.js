import 'server-only';
import { isSupabaseAdminConfigured, supabaseAdmin } from './supabaseAdmin.js';
import { STORE_ID } from './supabaseData.js';
import { isOfferUnderReview, loadVerifiedMarketplaceDealers, resolveListingDealerId } from './marketplaceDealers.js';
import { evaluatePurchasePolicy } from './purchasePolicy.js';

export async function catalogOrderNotice(locale = 'de') {
  if (locale === 'en') return 'You place a binding order with the named dealer. Pay by bank transfer after receiving the invoice and before dispatch.';
  if (locale === 'cs') return 'Objednávka u uvedeného prodejce je závazná. Zaplatíte převodem po obdržení faktury a před odesláním hodinek.';
  if (locale === 'fr') return 'Votre commande vous engage auprès du vendeur indiqué. Réglez par virement après réception de la facture, avant l’expédition.';
  if (locale === 'es') return 'El pedido es vinculante con el vendedor indicado. Paga por transferencia tras recibir la factura y antes del envío.';
  return 'Sie bestellen verbindlich beim angegebenen Händler. Sie zahlen per Überweisung nach Erhalt der Rechnung und vor dem Versand.';
}

function currentSourcePrice(product = {}) {
  const regular = Number(product.price);
  const proposedSale = Number(product.sale_price ?? product.salePrice);
  if (!(regular > 0) || !Number.isFinite(regular)) return null;
  return Number.isFinite(proposedSale) && proposedSale > 0 && proposedSale < regular ? proposedSale : regular;
}

// Some installations have no PostgREST relationship between disputes and orders.
// Keep each URL bounded and never request buyer or payment details.
async function dealerHasNoOpenDisputes(dealerId) {
  const batchSize = 100;
  let after = null;
  while (true) {
    let query = supabaseAdmin.from('orders').select('id', { count: 'exact' })
      .eq('store_id', STORE_ID).eq('dealer_user_id', dealerId)
      .order('id').limit(batchSize);
    if (after) query = query.gt('id', after);
    const { data, count, error } = await query;
    if (error || !Array.isArray(data) || !Number.isSafeInteger(count) || count < data.length) return false;
    if (!data.length) return count === 0;
    const ids = data.map(row => row.id);
    if (ids.some(id => !id) || ids.at(-1) === after) return false;
    const disputes = await supabaseAdmin.from('disputes').select('order_id', { count: 'exact', head: true })
      .in('order_id', ids).in('status', ['open', 'under_review']).limit(1);
    if (disputes.error || disputes.count !== 0) return false;
    if (data.length === count) return true;
    after = ids.at(-1);
  }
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
// approval and any outstanding dealer holds determine the route for every buyer.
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
  const policy = evaluatePurchasePolicy({ ...assessment, dealerId, sourceValueEur, platformEscrowPaymentReady: false });
  if (!assessment?.sellerApproved) return policy;
  if (sourceValueEur == null) return { ...policy, reasonCodes: ['eur_price_required'] };

  // Check the same dealer holds at display time and inside the reservation
  // transaction. Issuing payment instructions is a separate, later decision.
  try {
    const [profile, noOpenDisputes, readiness] = await Promise.all([
      supabaseAdmin.from('dealer_commerce_profiles').select('compliance_status,refund_status,escrow_enabled')
        .eq('store_id', STORE_ID).eq('dealer_user_id', dealerId).maybeSingle(),
      dealerHasNoOpenDisputes(dealerId),
      supabaseAdmin.rpc('kariv_invoice_checkout_ready_dealers', { p_store_id: STORE_ID })
        .eq('dealer_user_id', dealerId).maybeSingle(),
    ]);
    const row = profile.data;
    if (!readiness.error && Number.isSafeInteger(readiness.data?.policy_revision) &&
      readiness.data.policy_revision > 0 && !profile.error && noOpenDisputes &&
      (!row || (row.escrow_enabled !== false && row.compliance_status === 'clear' && row.refund_status === 'clear'))) {
      return { ...policy, purchaseRoute: 'invoice_order', escrowRequired: false, reasonCodes: ['invoice_before_dispatch'] };
    }
  } catch {
    // Do not accept an order if the dealer's standing cannot be checked.
  }
  return { ...policy, reasonCodes: ['dealer_review_required'] };
}
