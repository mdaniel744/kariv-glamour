'use server';

import { requireAdmin } from '@/lib/serverAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { STORE_ID } from '@/lib/supabaseData';
import { getProductPurchasePolicy } from '@/lib/purchasePolicyServer';
import { sendInvoiceNotice } from '@/lib/guestOrderEmail';
import { readPublicProducts } from './publicProducts.js';
import { getAdminOrder } from './orders.js';

const locked = { ok: false, error: 'Der Zahlungseinzug durch Kariv ist noch nicht freigegeben. Es wurden keine Zahlungsdaten freigegeben.' };
const changed = { ok: false, error: 'Bitte prüfen Sie den Vorgang, den Händler, den Preis und die Zahlungsfreigabe erneut.' };

async function assess(id) {
  const admin = await requireAdmin();
  // A verified bank alone does not establish a right to collect dealer funds.
  if (process.env.KARIV_INVOICE_COLLECTION_APPROVED !== 'true') return locked;
  const order = await getAdminOrder(id);
  const reserved = order?.invoiceOrder === true && order.inventoryReserved === true;
  if (!order || (!reserved && !(order.availabilityRequest && order.availabilityConfirmed && !order.inventoryReserved)) || order.invoiceIssued ||
    order.escrowStatus !== 'pending_review' || order.purchaseStatus !== 'awaiting_seller_confirmation' ||
    order.paymentProofUrl || order.products.length !== 1 ||
    !order.billingDetails || !order.customerEmail || order.currency !== 'EUR' ||
    order.shippingDetails?.country !== 'DE') return changed;
  const productId = order.products[0].productId;
  const [{ data: product, error }, [listing], ready] = await Promise.all([
    supabaseAdmin.from('products').select('*').eq('store_id', STORE_ID).eq('id', productId).maybeSingle(),
    reserved ? [] : readPublicProducts({ id: productId }),
    supabaseAdmin.rpc('kariv_escrow_checkout_ready_dealers', { p_store_id: STORE_ID })
      .eq('dealer_user_id', order.dealerId).maybeSingle(),
  ]);
  if (ready.error || !ready.data?.policy_revision) {
    return { ok: false, error: 'Für diesen Händler ist keine verifizierte Zahlungsabwicklung verfügbar.' };
  }
  if (error || !product || product.status !== 'active' ||
    (!reserved && (!(product.stock_quantity > 0) || listing?.dealerId !== order.dealerId))) return changed;
  const policy = await getProductPurchasePolicy(product);
  if (policy?.purchaseRoute !== 'invoice_order' || policy.dealerId !== order.dealerId ||
    policy.sellerName !== order.dealerName || policy.sourceValueEur !== Number(order.totalAmount)) return changed;
  return { ok: true, seller: policy.sellerName, admin: admin.id, updatedAt: product.updated_at ?? null };
}

export async function getInvoiceReadiness(id) {
  const result = await assess(id);
  return result.ok ? { ok: true } : result;
}

export async function issueDealerInvoice(id, fields) {
  const readiness = await assess(id);
  if (!readiness.ok) return readiness;
  const invoice = { authorized: fields?.authorized === true, seller: readiness.seller };
  const invalid = { ok: false, error: 'Bitte prüfen Sie die Rechnungsdaten und bestätigen Sie Vollmacht und Umsatzsteuer.' };
  for (const key of ['number', 'address', 'tax_id', 'delivery', 'mandate']) {
    const value = typeof fields?.[key] === 'string' ? fields[key].trim() : '';
    if (value.length < 3 || value.length > 200 || /[\x00-\x1f]|iban\b|[a-z]{2}\d{2}(?:\s*\d){11,30}/i.test(value)) return invalid;
    invoice[key] = value;
  }
  if (!invoice.authorized || !/^[a-zA-Z0-9/._-]{3,60}$/.test(invoice.number)) return invalid;
  const { data, error } = await supabaseAdmin.rpc('issue_kariv_dealer_invoice', {
    p_store_id: STORE_ID, p_order_id: id, p_admin_id: readiness.admin, p_invoice: invoice,
    p_product_updated_at: readiness.updatedAt,
  });
  if (error?.code === '23505') return { ok: false, error: 'Rechnungsnummer oder Bestellung wurde bereits verwendet. Bitte prüfen Sie die Bestellung.' };
  if (error || data !== true) return changed;
  const order = await getAdminOrder(id);
  if (!order?.invoiceIssued || order.invoiceNumber !== invoice.number) {
    return { ok: false, error: 'Status unklar. Bitte laden Sie die Bestellung neu, bevor Sie weitere Schritte ausführen.' };
  }
  const emailed = order.sellerPaymentInstructions ? await sendInvoiceNotice(order).catch(() => false) : false;
  return { ok: true, order, emailed };
}
