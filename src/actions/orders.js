'use server';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUser, requireUser, requireDealer, requireAdmin } from '@/lib/serverAuth';
import { getGuestOrderBuyer, getOrderBuyer, guestBuyerId, guestNetworkKey, isOrderId, setGuestAccess } from '@/lib/orderBuyer';
import { sendGuestOrderEmail, sendRequestAlert } from '@/lib/guestOrderEmail';
import { STORE_ID } from '@/lib/supabaseData';
import { loadIdentities } from '@/lib/orderIdentities';
import {
  mapOrderRow,
  mapOrderMessageRow,
  mapDisputeRowForBuyer,
  mapDisputeRowForAdmin,
  deriveOrderStatus,
} from '@/lib/orderShaping';
import { isValidEscrowTransition } from '@/lib/escrowConstants';
import { readPublicProducts } from './publicProducts.js';
import { getProductPricing } from '@/lib/productMerchant';
import { matchesCheckoutPrice } from '@/lib/currencyConversion';
import { loadCatalogTranslations } from '@/lib/catalogTranslations';
import { getProductPurchasePolicy } from '@/lib/purchasePolicyServer';
import { getShippingAddressError, getShippingEstimate } from '@/lib/shipping';
import { GERMAN_VAT_RATE, getCheckoutQuote } from '@/lib/checkoutTerms';
import { PURCHASE_ROUTES, purchasePolicySnapshot } from '@/lib/purchasePolicy';

const PAYMENT_PROOF_BUCKET = 'kariv-payment-proofs';
const PAYMENT_PROOF_URL_TTL_SECONDS = 5 * 60;

function privateProofPrefix(order) {
  return `${STORE_ID}/${order.id}/${order.buyer_user_id}/`;
}

function isOwnedPrivateProofKey(order, proofKey) {
  if (typeof proofKey !== 'string' || /^https?:\/\//i.test(proofKey)) return false;
  const prefix = privateProofPrefix(order);
  const fileName = proofKey.startsWith(prefix) ? proofKey.slice(prefix.length) : '';
  return !fileName.includes('/') && /^[0-9a-f-]{36}\.(?:pdf|webp)$/i.test(fileName);
}

async function finalizePrivatePaymentProof(stagedKey, prefix, extension) {
  const bucket = supabaseAdmin.storage.from(PAYMENT_PROOF_BUCKET);
  const { data: stagedFile, error: downloadError } = await bucket.download(stagedKey);
  if (downloadError || !stagedFile) throw new Error(downloadError?.message || 'The staged payment proof could not be read.');

  const immutableKey = `${prefix}${crypto.randomUUID()}.${extension}`;
  const contentType = extension === 'pdf' ? 'application/pdf' : 'image/webp';
  const bytes = Buffer.from(await stagedFile.arrayBuffer());
  const { error: uploadError } = await bucket.upload(immutableKey, bytes, {
    contentType,
    cacheControl: 'no-store',
    upsert: false,
  });
  if (uploadError) throw new Error(uploadError.message);
  return immutableKey;
}

function projectOrderForAudience(order, audience) {
  if (audience !== 'dealer') return order;
  const fulfillmentReady = ['funds_secured', 'shipped', 'verified', 'funds_released'].includes(order.escrowStatus);
  return {
    ...order,
    buyerId: undefined,
    idempotencyKey: undefined,
    sellerPaymentInstructions: order.purchaseRoute === PURCHASE_ROUTES.DEALER_DIRECT ? order.sellerPaymentInstructions : '',
    invoiceDetails: null,
    customerEmail: '',
    billingDetails: null,
    customerName: fulfillmentReady ? order.customerName : 'Buyer',
    shippingDetails: fulfillmentReady ? order.shippingDetails : null,
    paymentProofUrl: order.purchaseRoute === PURCHASE_ROUTES.DEALER_DIRECT ? order.paymentProofUrl : null,
    justificationMessage: null,
  };
}

async function shapeRows(rows, { includePolicyAudit = false, audience = 'buyer' } = {}) {
  const hydratedRows = await attachPrivateOrderData(rows.filter(row => !staged(row)));
  const ids = hydratedRows.flatMap(r => [r.buyer_user_id, r.dealer_user_id]);
  const identities = await loadIdentities(ids);
  return hydratedRows.map((row) => {
    const shaped = mapOrderRow(row, { identities, includePolicyAudit });
    // payment_reference stores a private object key. Only expose a temporary
    // URL after the surrounding query has established this audience's access.
    shaped.paymentProofUrl = row.payment_proof_signed_url || null;
    return projectOrderForAudience(shaped, audience);
  });
}

async function attachPrivateOrderData(rows) {
  const orderIds = rows.map((row) => row.id).filter(Boolean);
  if (!orderIds.length) return rows;
  let instructionsByOrder = new Map();
  let auditsByOrder = new Map();
  const contactIds = rows.filter(row => row.purchase_policy_version === 4).map(row => row.id);
  const contacts = new Map();
  if (contactIds.length) {
    const result = await supabaseAdmin.from('kariv_checkout_contacts').select('order_id,email,billing_address')
      .eq('store_id', STORE_ID).in('order_id', contactIds);
    for (const c of result.data || []) contacts.set(c.order_id, c);
  }
  try {
    const directOrderIds = rows
      .filter((row) => row.purchase_route === PURCHASE_ROUTES.DEALER_DIRECT)
      .map((row) => row.id)
      .filter(Boolean);
    const [instructionResult, auditResult] = await Promise.all([
      supabaseAdmin
        .from('order_payment_instructions')
        .select('order_id, instructions')
        .eq('store_id', STORE_ID)
        .in('order_id', orderIds),
      directOrderIds.length
        ? supabaseAdmin
          .from('order_purchase_policy_audits')
          .select('order_id, source_value_eur, dealer_policy_revision')
          .eq('store_id', STORE_ID)
          .in('order_id', directOrderIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (!instructionResult.error) {
      instructionsByOrder = new Map((instructionResult.data || []).map((item) => [item.order_id, item.instructions]));
    }
    if (!auditResult.error) {
      auditsByOrder = new Map((auditResult.data || []).map((item) => [item.order_id, item]));
    }
  } catch {
    // The order can still be displayed safely without private instructions.
  }

  return Promise.all(rows.map(async (row) => {
    const awaitingUnsubmittedPayment = row.escrow_status === 'dealer_accepted'
      && (!row.purchase_status || row.purchase_status === 'awaiting_payment')
      && !row.payment_reference;
    let paymentInstructions = awaitingUnsubmittedPayment
      ? (instructionsByOrder.get(row.id) || '')
      : '';

    // Dealer bank details are copied at acceptance, but remain visible only
    // while the dealer is still eligible under the exact policy revision the
    // buyer accepted. Any suspension, dispute, refund hold or approval change
    // therefore fails closed before the buyer sees a payment destination.
    if (paymentInstructions && row.purchase_route === PURCHASE_ROUTES.DEALER_DIRECT) {
      const audit = auditsByOrder.get(row.id);
      if (!audit || !row.dealer_user_id) {
        paymentInstructions = '';
      } else {
        try {
          const { data: eligible, error } = await supabaseAdmin.rpc('kariv_order_direct_payment_eligible', {
            p_store_id: STORE_ID,
            p_dealer_user_id: row.dealer_user_id,
            p_order_id: row.id,
          });
          if (error || eligible !== true) paymentInstructions = '';
        } catch {
          paymentInstructions = '';
        }
      }
    }

    if (paymentInstructions && row.purchase_policy_version === 4 && row.purchase_route === PURCHASE_ROUTES.ESCROW) {
      const { data, error } = await supabaseAdmin.rpc('kariv_escrow_order_payable', { p_store_id: STORE_ID, p_order_id: row.id });
      if (error || data !== true) paymentInstructions = '';
    }
    let signedUrl = null;
    if (isOwnedPrivateProofKey(row, row.payment_reference) && supabaseAdmin?.storage) {
      try {
        const { data, error } = await supabaseAdmin.storage
          .from(PAYMENT_PROOF_BUCKET)
          .createSignedUrl(row.payment_reference, PAYMENT_PROOF_URL_TTL_SECONDS);
        if (!error) signedUrl = data?.signedUrl || null;
      } catch {
        signedUrl = null;
      }
    }
    return {
      ...row,
      checkout_contact: contacts.get(row.id),
      seller_payment_instructions: paymentInstructions,
      payment_proof_signed_url: signedUrl,
    };
  }));
}

// Newest 'justification_request' message counts only if it's newer than the
// newest 'payment_sent' — self-clears once the buyer re-uploads proof, no
// field to manually reset. Uses select('*') and reads m.kind defensively:
// if the order_messages.kind/subject migration hasn't landed yet, m.kind is
// just undefined for every row and this safely returns null.
async function loadJustificationMessage(orderId) {
  const { data } = await supabaseAdmin
    .from('order_messages')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
    .limit(20);
  const rows = data || [];
  const lastJustification = rows.find(m => m.kind === 'justification_request');
  if (!lastJustification) return null;
  const lastPaymentSent = rows.find(m => m.kind === 'payment_sent');
  if (lastPaymentSent && new Date(lastPaymentSent.created_at) > new Date(lastJustification.created_at)) return null;
  return lastJustification.message;
}

async function shapeOrderDetail(row, { includePolicyAudit = false, audience = 'buyer' } = {}) {
  const [hydratedRow] = await attachPrivateOrderData([row]);
  const [justificationMessage, identities] = await Promise.all([
    loadJustificationMessage(hydratedRow.id),
    loadIdentities([hydratedRow.buyer_user_id, hydratedRow.dealer_user_id]).catch(() => new Map()),
  ]);
  const shaped = mapOrderRow(hydratedRow, { justificationMessage, identities, includePolicyAudit });
  shaped.paymentProofUrl = hydratedRow.payment_proof_signed_url || null;
  return projectOrderForAudience(shaped, audience);
}

// ============================================================================
// Buyer
// ============================================================================

export async function getMyOrders({ limit = 50 } = {}) {
  const user = await requireUser();
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('store_id', STORE_ID)
    .eq('buyer_user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return shapeRows(data || []);
}

export async function getMyOrder(orderId) {
  const user = await getOrderBuyer(orderId);
  if (!user) return null;
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('buyer_user_id', user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || staged(data)) return null;
  return shapeOrderDetail(data);
}

export async function restoreGuestOrderAccess(orderId, accessKey) {
  const buyer = guestBuyerId(accessKey);
  if (!isOrderId(orderId) || !buyer) return false;
  const { data, error } = await supabaseAdmin.from('orders').select('id').eq('id', orderId)
    .eq('store_id', STORE_ID).eq('buyer_user_id', buyer).eq('purchase_policy_version', 4).maybeSingle();
  if (error || !data) return false;
  await setGuestAccess(orderId, accessKey);
  return true;
}

export async function getGuestReceipt(orderId) {
  if (!(await getGuestOrderBuyer(orderId))) return null;
  const order = await getMyOrder(orderId);
  if (!order || (!order.availabilityRequest && order.purchaseRoute !== PURCHASE_ROUTES.ESCROW)) return null;
  return { order, dispute: await getMyOrderDispute(orderId) };
}

function cleanBillingAddress(value) {
  if (!value || ['fullName', 'street', 'city', 'postalCode', 'country'].some(k =>
    typeof value[k] !== 'string' || !value[k].trim() || value[k].length > 240)) return null;
  return Object.fromEntries(['fullName', 'street', 'city', 'postalCode', 'country', 'phone'].map(k =>
    [k, typeof value[k] === 'string' ? value[k].trim().slice(0, 240) : '']));
}

async function checkoutResult(row, accessKey) {
  const order = await shapeOrderDetail(row);
  if (!accessKey && !order.availabilityRequest) return { ok: true, order };
  if (accessKey) await setGuestAccess(row.id, accessKey);
  const guestOrderPath = accessKey ? '/guest-order/' + row.id + '#' + accessKey : undefined;
  const result = { ok: true, order, guestOrderPath };
  if (order.availabilityRequest && row.purchase_status !== 'awaiting_seller_confirmation') return result;
  // Never put a guest capability into a staff alert or a dealer projection.
  const { data: contact } = await supabaseAdmin.from('kariv_checkout_contacts')
    .update({ confirmation_claimed_at: new Date().toISOString() }).eq('store_id', STORE_ID).eq('order_id', row.id)
    .is('confirmation_claimed_at', null).select('email').maybeSingle();
  if (contact) {
    const sent = await sendGuestOrderEmail(contact.email, guestOrderPath || '/portal/orders/' + row.id,
      order.orderReference, order.availabilityRequest).catch(() => false);
    if (!sent) {
      await supabaseAdmin.from('kariv_checkout_contacts').update({ confirmation_claimed_at: null })
        .eq('store_id', STORE_ID).eq('order_id', row.id);
    }
    return { ...result, confirmationEmailSent: sent };
  }
  return result;
}

function isRequest(row) {
  return row?.purchase_policy_version === 4 && row.purchase_route === 'manual_review' &&
    row.purchase_policy_snapshot?.origin === 'availability_request';
}

function staged(row) {
  return isRequest(row) && row.purchase_status === 'pending';
}

// Enforce a unique checkout attempt with the existing orders primary key, even
// on installations without a unique buyer/idempotency index. The ID is public,
// never a guest access credential.
async function requestId(buyer, key) {
  const bytes = new TextEncoder().encode(JSON.stringify(['kariv-request-v1', STORE_ID, buyer, key]));
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes));
  hash[6] = (hash[6] & 15) | 80;
  hash[8] = (hash[8] & 63) | 128;
  return hash.subarray(0, 16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

async function requestLimit(email, network, buyerId) {
  const since = hours => new Date(Date.now() - hours * 3600000).toISOString();
  const countBy = (key, value, hours) => supabaseAdmin.from('kariv_checkout_contacts')
    .select('order_id', { head: true, count: 'exact' }).eq('store_id', STORE_ID)
    .eq(key, value).gte('created_at', since(hours));
  const results = await Promise.all([
    countBy('email', email, 24),
    network ? countBy('guest_network', network, 1) : null,
    supabaseAdmin.from('orders').select('id', { head: true, count: 'exact' }).eq('store_id', STORE_ID)
      .eq('buyer_user_id', buyerId).gte('created_at', since(24)),
  ]);
  return results.some((r, i) => (i !== 1 || network) && (r.error || !Number.isInteger(r.count) || r.count >= [3, 8, 8][i]));
}

const saveFailure = { ok: false, error: 'Die Anfrage konnte nicht gespeichert werden. Bitte versuchen Sie es mit derselben Anfrage erneut.' };

export async function createOrder({
  productId,
  shippingDetails,
  billingDetails,
  email,
  guestAccessKey,
  idempotencyKey,
  locale = 'de',
  expectedPrice,
  expectedCurrency,
  expectedPurchaseRoute,
  expectedSellerKey,
  buyerRequestsProtection = false,
}) {
  const account = await getCurrentUser();
  const guestId = account ? null : guestBuyerId(guestAccessKey);
  const user = account || (guestId ? { id: guestId } : null);
  if (!user) return { ok: false, error: 'Bitte öffnen Sie die Gastkasse erneut.' };
  if (typeof idempotencyKey !== 'string' || !idempotencyKey || idempotencyKey.length > 150) return { ok: false, error: 'Ungültige Bestellreferenz.' };

  const readPriorOrder = () => supabaseAdmin
    .from('orders')
    .select('*')
    .eq('store_id', STORE_ID)
    .eq('idempotency_key', idempotencyKey)
    .eq('buyer_user_id', user.id)
    .maybeSingle();
  const { data: existing, error: priorError } = await readPriorOrder();
  if (priorError) return saveFailure;
  if (existing && !staged(existing)) return checkoutResult(existing, guestId ? guestAccessKey : null);
  if (locale !== 'de') return { ok: false, error: 'Bitte öffnen Sie die deutsche Kasse und prüfen Sie die Bestelldaten erneut.' };
  const addressError = getShippingAddressError(shippingDetails);
  if (addressError === 'unsupportedCountry') return { ok: false, code: 'UNSUPPORTED_SHIPPING_DESTINATION', error: 'Die Lieferung an dieses Ziel ist nicht verfügbar.' };
  if (addressError) return { ok: false, code: 'INVALID_SHIPPING_ADDRESS', error: 'Bitte prüfen Sie die vollständige Lieferanschrift und Postleitzahl.' };
  const billing = cleanBillingAddress(billingDetails);
  const contactEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!billing || !cleanBillingAddress(shippingDetails) || contactEmail.length > 254 ||
    !/^[^\s@,;<>()[\]"\\]+@[^\s@,;<>()[\]"\\]+\.[^\s@,;<>()[\]"\\]+$/.test(contactEmail)) {
    return { ok: false, error: 'Bitte prüfen Sie die E-Mail-Adresse und die vollständige Rechnungsanschrift.' };
  }
  const deliveryEstimate = getShippingEstimate(shippingDetails.country, new Date());
  const address = {
    fullName: shippingDetails.fullName.trim(), street: shippingDetails.street.trim(), city: shippingDetails.city.trim(),
    postalCode: shippingDetails.postalCode.trim(), country: deliveryEstimate.countryCode,
    phone: typeof shippingDetails.phone === 'string' ? shippingDetails.phone.trim() : '',
  };
  // These values only prove which terms the buyer reviewed. They never choose
  // the live route or seller: both are recalculated below from current,
  // tenant-scoped records. Check them after an idempotent replay so a retry of
  // an already-created order remains safe across client upgrades.
  if (
    expectedPurchaseRoute !== 'availability_request' ||
    !/^dealer:[^:\s]{1,200}$/.test(expectedSellerKey || '')
  ) {
    return { ok: false, error: 'Bitte laden Sie die Kasse erneut, damit die Kaufbedingungen geprüft werden können.' };
  }

  const { data: product, error: productError } = await supabaseAdmin
    .from('products')
    .select('*, brands(name)')
    .eq('id', productId)
    .eq('store_id', STORE_ID)
    .maybeSingle();
  if (productError || !product) return { ok: false, error: 'Diese Uhr ist nicht mehr verfügbar.' };
  if (product.status !== 'active') return { ok: false, error: 'Diese Uhr steht nicht mehr zum Verkauf.' };
  if ((product.stock_quantity ?? 0) < 1) {
    // A concurrent retry may have reserved the last unit since the first read.
    const { data: prior } = await readPriorOrder();
    return prior && !staged(prior) ? checkoutResult(prior, guestId ? guestAccessKey : null) : { ok: false, error: 'Diese Uhr wurde bereits verkauft.' };
  }

  const attrs = product.attributes || {};
  // Recompute from the fresh, tenant-scoped database row, never a client total.
  const pricing = getProductPricing({ price: product.price, salePrice: product.sale_price, currency: product.currency });
  if (pricing.price == null || !pricing.currency) return { ok: false, error: 'Für diese Uhr liegt derzeit kein gültiger Kaufpreis vor. Bitte kontaktieren Sie uns.' };
  if (pricing.currency !== 'EUR') return { ok: false, code: 'UNSUPPORTED_CURRENCY',
    error: 'Die Bestellanfrage ist nur für Angebote mit einem in EUR ausgewiesenen Kaufpreis verfügbar.' };
  if (!matchesCheckoutPrice(pricing, expectedPrice, expectedCurrency)) return {
    ok: false, code: 'PRICE_CHANGED', pricing,
    error: 'Der Preis wurde aktualisiert. Bitte prüfen und bestätigen Sie den neuen Gesamtbetrag.',
  };
  const purchasePolicy = await getProductPurchasePolicy(product, {
    buyerRequestsProtection: buyerRequestsProtection === true,
  });
  if (!purchasePolicy) return { ok: false, error: 'Der Zahlungsweg für diese Bestellung konnte nicht geprüft werden.' };
  if (!purchasePolicy.dealerId || purchasePolicy.purchaseRoute === PURCHASE_ROUTES.MANUAL_REVIEW) {
    return {
      ok: false,
      code: 'MANUAL_REVIEW_REQUIRED',
      error: 'Kariv muss diese Bestellung vorab prüfen. Bitte kontaktieren Sie unseren Kundenservice.',
    };
  }
  // This is a confirmation check, not a client-selected route. If live dealer
  // state changes while checkout is open, require the buyer to review and
  // accept the newly displayed payment recipient/protection terms.
  const evaluatedSellerKey = `dealer:${purchasePolicy.dealerId}`;
  if (
    purchasePolicy.sellerApproved !== true || purchasePolicy.purchaseRoute !== expectedPurchaseRoute ||
    evaluatedSellerKey !== expectedSellerKey
  ) {
    return {
      ok: false,
      code: 'PURCHASE_ROUTE_CHANGED',
      error: 'Der Verkäufer oder die Zahlungs- und Schutzbedingungen haben sich während des Checkouts geändert. Bitte prüfen Sie die aktualisierten Angaben und bestätigen Sie erneut.',
    };
  }

  const [listing] = await readPublicProducts({ id: product.id });
  if (!listing || listing.dealerId !== purchasePolicy.dealerId) {
    return { ok: false, error: 'Dieses Angebot ist derzeit nicht verfügbar.' };
  }
  const translations = await loadCatalogTranslations(supabaseAdmin, STORE_ID, 'product', [product.id]).catch(() => ({}));
  const translatedProduct = translations[product.id] || {};
  const quote = getCheckoutQuote({ amount: pricing.price, currency: pricing.currency, country: address.country });
  const lineItem = {
    product_id: product.id,
    title: listing.productTitle_de,
    ...Object.fromEntries(['en', 'de', 'cs'].flatMap((language) => translatedProduct[`productTitle_${language}`] ? [[`title_${language}`, translatedProduct[`productTitle_${language}`]]] : [])),
    title_de: listing.productTitle_de,
    brand: product.brands?.name || '',
    condition: attrs['Condition'] || '',
    price: pricing.price,
    net_amount: quote.netAmount,
    vat_amount: quote.vatAmount,
    vat_rate: GERMAN_VAT_RATE,
    currency: pricing.currency,
    image: Array.isArray(product.images) ? product.images[0] : null,
    quantity: 1,
  };

  // No inventory reservation, payment instruction, or sale at request time.
  // Only promote a request into the work queue after its private contact is
  // durable. A retry can finish a staged write without replacing contact data.
  const network = guestId ? await guestNetworkKey() : null;
  let pending = existing;
  if (!pending) {
    if (await requestLimit(contactEmail, network, user.id)) {
      return { ok: false, error: 'Das Anfragelimit ist erreicht. Bitte wenden Sie sich an den Kundenservice.' };
    }
    const { data, error } = await supabaseAdmin.from('orders').insert({
      id: await requestId(user.id, idempotencyKey), store_id: STORE_ID, buyer_user_id: user.id,
      dealer_user_id: purchasePolicy.dealerId, products: [lineItem], total_amount: pricing.price, currency: 'EUR',
      payment_method: 'bank_transfer', escrow_status: 'pending_review', purchase_route: 'manual_review',
      purchase_status: 'pending', buyer_selected_protection: false, purchase_policy_version: 4,
      purchase_policy_snapshot: { ...purchasePolicySnapshot(purchasePolicy), origin: 'availability_request',
        purchase_route: 'manual_review', payment_due: false },
      shipping_status: 'not_shipped', shipping_address: address, idempotency_key: idempotencyKey,
      inventory_reserved: false, reservation_expires_at: null,
    }).select('*').single();
    if (error && error.code !== '23505') return saveFailure;
    pending = data || (await readPriorOrder()).data;
  }
  if (!pending || pending.products?.[0]?.product_id !== product.id ||
      pending.dealer_user_id !== purchasePolicy.dealerId || Number(pending.total_amount) !== pricing.price ||
      pending.purchase_policy_snapshot?.seller_name !== purchasePolicy.sellerName ||
      Object.entries(address).some(([k, v]) => pending.shipping_address?.[k] !== v)) return saveFailure;
  if (!staged(pending)) return checkoutResult(pending, guestId ? guestAccessKey : null);
  const write = await supabaseAdmin.from('kariv_checkout_contacts').upsert({
    store_id: STORE_ID, order_id: pending.id, email: contactEmail, billing_address: billing,
    is_guest: Boolean(guestId), guest_network: network,
  }, { onConflict: 'order_id', ignoreDuplicates: true });
  if (write.error) return saveFailure;
  const { data: saved } = await supabaseAdmin.from('kariv_checkout_contacts').select('email,billing_address')
    .eq('order_id', pending.id).eq('store_id', STORE_ID).maybeSingle();
  if (saved?.email !== contactEmail ||
      Object.entries(billing).some(([k, v]) => saved.billing_address?.[k] !== v)) return saveFailure;
  const { data: submitted, error } = await supabaseAdmin.from('orders')
    .update({ purchase_status: 'awaiting_seller_confirmation', updated_at: new Date().toISOString() })
    .eq('store_id', STORE_ID).eq('id', pending.id).eq('buyer_user_id', user.id)
    .eq('purchase_route', 'manual_review').eq('purchase_status', 'pending').eq('escrow_status', 'pending_review')
    .select('*').maybeSingle();
  if (error) return saveFailure;
  const created = submitted || (await readPriorOrder()).data;
  if (!created || staged(created)) return saveFailure;
  if (submitted) await sendRequestAlert(created.id).catch(() => false);

  // Save this as the buyer's default shipping profile for next time.
  if (account) await supabaseAdmin.from('customers').upsert(
    { store_id: STORE_ID, clerk_user_id: user.id, shipping_address: address, updated_at: new Date().toISOString() },
    { onConflict: 'store_id,clerk_user_id' }
  );

  return checkoutResult(created, guestId ? guestAccessKey : null);
}

export async function selectPaymentMethod(orderId, paymentMethod) {
  const user = await getOrderBuyer(orderId);
  if (!user) return { ok: false, error: 'Order not found.' };
  // Crypto checkout is intentionally deferred. Enforce the same restriction
  // on the server so the unfinished provider flow cannot be reached by
  // calling this action directly.
  if (paymentMethod !== 'bank_transfer') return { ok: false, error: 'Invalid payment method.' };

  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).eq('buyer_user_id', user.id).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  const awaitingPayment = orderRow.escrow_status === 'dealer_accepted' &&
    (!orderRow.purchase_status || orderRow.purchase_status === 'awaiting_payment');
  if (!awaitingPayment) {
    return { ok: false, error: 'Payment method can only be selected once the dealer has accepted the order.' };
  }

  let updateQuery = supabaseAdmin
    .from('orders')
    .update({ payment_method: paymentMethod, updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('buyer_user_id', user.id)
    .eq('escrow_status', 'dealer_accepted');
  if (orderRow.purchase_status) updateQuery = updateQuery.eq('purchase_status', 'awaiting_payment');
  const { data, error } = await updateQuery.select().maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: 'This order changed while you were updating payment. Please refresh.' };
  return { ok: true, order: await shapeOrderDetail(data) };
}

export async function confirmPaymentSent(orderId, paymentProofKey) {
  const user = await getOrderBuyer(orderId);
  if (!user) return { ok: false, error: 'Order not found.' };
  const expectedPrefix = `${STORE_ID}/${orderId}/${user.id}/`;
  const fileName = typeof paymentProofKey === 'string' && paymentProofKey.startsWith(expectedPrefix)
    ? paymentProofKey.slice(expectedPrefix.length)
    : '';
  if (
    /^https?:\/\//i.test(paymentProofKey || '') ||
    fileName.includes('/') ||
    !/^pending\.(?:pdf|webp)$/i.test(fileName)
  ) {
    return { ok: false, error: 'Upload payment proof from this order before confirming payment.' };
  }

  const { data: currentOrder } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('buyer_user_id', user.id)
    .maybeSingle();
  if (!currentOrder) return { ok: false, error: 'Order not found.' };
  if (currentOrder.payment_reference) {
    if (isOwnedPrivateProofKey(currentOrder, currentOrder.payment_reference)) {
      return { ok: true, order: await shapeOrderDetail(currentOrder) };
    }
    return { ok: false, error: 'This order already has payment evidence that requires Kariv support review.' };
  }

  const extension = fileName.endsWith('.pdf') ? 'pdf' : 'webp';
  let immutableProofKey;
  try {
    immutableProofKey = await finalizePrivatePaymentProof(paymentProofKey, expectedPrefix, extension);
  } catch (finalizeError) {
    return { ok: false, error: finalizeError.message || 'The private payment proof could not be finalized.' };
  }

  const proofRpc = currentOrder.purchase_policy_version === 4 ? 'submit_kariv_escrow_proof' : 'submit_kariv_payment_proof';
  const { data: submitted, error } = await supabaseAdmin.rpc(proofRpc, {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_buyer_user_id: user.id,
    p_proof_key: immutableProofKey,
  });
  if (error || submitted !== true) {
    // A lost RPC response is ambiguous. Check the row before deleting the
    // immutable object so evidence that was actually committed is preserved.
    const { data: afterFailure } = await supabaseAdmin
      .from('orders')
      .select('payment_reference')
      .eq('id', orderId)
      .eq('store_id', STORE_ID)
      .eq('buyer_user_id', user.id)
      .maybeSingle();
    if (afterFailure?.payment_reference !== immutableProofKey) {
      await supabaseAdmin.storage.from(PAYMENT_PROOF_BUCKET).remove([immutableProofKey]).catch(() => {});
    }
    if (afterFailure?.payment_reference === immutableProofKey) {
      const { data: committedOrder } = await supabaseAdmin
        .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).eq('buyer_user_id', user.id).maybeSingle();
      if (committedOrder) {
        await supabaseAdmin.storage.from(PAYMENT_PROOF_BUCKET).remove([paymentProofKey]).catch(() => {});
        return { ok: true, order: await shapeOrderDetail(committedOrder) };
      }
    }
    const message = error?.message || 'This order changed while proof was being submitted. Please refresh.';
    if (/eligibility changed|policy assessment|seller approval/i.test(message)) {
      return { ok: false, code: 'PURCHASE_ROUTE_CHANGED', error: 'The seller payment terms changed. Please contact Kariv support before sending payment.' };
    }
    return { ok: false, error: message };
  }

  await supabaseAdmin.storage.from(PAYMENT_PROOF_BUCKET).remove([paymentProofKey]).catch(() => {});

  const { data: updated, error: readError } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('buyer_user_id', user.id)
    .maybeSingle();
  if (readError || !updated) return { ok: false, error: readError?.message || 'Payment proof was submitted but the order could not be refreshed.' };
  return { ok: true, order: await shapeOrderDetail(updated) };
}

export async function cancelMyUnpaidOrder(orderId) {
  const user = await getOrderBuyer(orderId);
  if (!user) return { ok: false, error: 'Order not found.' };
  const { data: orderRow, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('buyer_user_id', user.id)
    .maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.payment_reference) return { ok: false, error: 'Contact Kariv support to cancel after submitting payment proof.' };
  if (isRequest(orderRow)) return closeRequest(orderRow, 'buyer', user.id);
  if (orderRow.purchase_policy_version === 4) return { ok: false, error: 'Bitte wenden Sie sich zur Stornierung an Kariv. Zuerst prüfen wir, ob Ihre Überweisung bereits unterwegs ist.' };
  return cancelReservedOrder(orderId, { audience: 'buyer' });
}

export async function flagOrder(orderId, reason, description) {
  const user = await getOrderBuyer(orderId);
  if (!user) return { ok: false, error: 'Order not found.' };
  const normalizedReason = typeof reason === 'string' ? reason.trim() : '';
  const normalizedDescription = typeof description === 'string' ? description.trim() : '';
  if (!normalizedReason || normalizedReason.length > 100 || normalizedDescription.length < 10 || normalizedDescription.length > 4000) {
    return { ok: false, error: 'Choose a reason and provide a short description of the issue.' };
  }

  // The database function locks the parent order while it validates the
  // review window and inserts the dispute. That makes it atomic with the
  // scheduled/admin completion function.
  const { data: disputeId, error } = await supabaseAdmin.rpc('open_kariv_order_dispute', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_buyer_user_id: user.id,
    p_reason: normalizedReason,
    p_description: normalizedDescription,
  });
  if (error || !disputeId) return { ok: false, error: error?.message || 'Unable to open this dispute.' };
  const { data } = await supabaseAdmin.from('disputes').select('*').eq('id', disputeId).maybeSingle();
  return data ? { ok: true, dispute: mapDisputeRowForBuyer(data) } : { ok: false, error: 'Unable to load the new dispute.' };
}

export async function getMyOrderDispute(orderId) {
  const user = await getOrderBuyer(orderId);
  if (!user) return null;
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id').eq('id', orderId).eq('store_id', STORE_ID).eq('buyer_user_id', user.id).maybeSingle();
  if (!orderRow) return null;
  const { data, error } = await supabaseAdmin
    .from('disputes').select('*').eq('order_id', orderId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapDisputeRowForBuyer(data) : null;
}

export async function getMyOrderMessages({ limit = 200 } = {}) {
  const user = await requireUser();
  const { data: myOrders } = await supabaseAdmin
    .from('orders').select('id, buyer_user_id').eq('store_id', STORE_ID).eq('buyer_user_id', user.id);
  const orders = myOrders || [];
  if (!orders.length) return [];
  const orderMap = new Map(orders.map(o => [o.id, o]));

  // Scoped to the buyer conversation only — recipient_role distinguishes
  // which two-party thread a row belongs to (buyer<->staff vs
  // dealer<->staff); sender alone can't tell them apart since both threads
  // use sender:'admin' for the staff side.
  const { data, error } = await supabaseAdmin
    .from('order_messages').select('*').in('order_id', orders.map(o => o.id)).eq('recipient_role', 'buyer').in('sender', ['buyer', 'admin']).order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  const rows = data || [];
  const identities = await loadIdentities(rows.map(m => m.sender_user_id).concat(orders.map(o => o.buyer_user_id)));
  return rows.map(m => mapOrderMessageRow(m, { order: orderMap.get(m.order_id), identities }));
}

export async function sendOrderMessage(orderId, subject, message) {
  const user = await requireUser();
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id, buyer_user_id').eq('id', orderId).eq('store_id', STORE_ID).eq('buyer_user_id', user.id).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };

  const { data, error } = await supabaseAdmin
    .from('order_messages')
    .insert({ order_id: orderId, sender: 'buyer', sender_user_id: user.id, recipient_role: 'buyer', subject, message, kind: 'message', is_read: false })
    .select().single();
  if (error) return { ok: false, error: error.message };

  const identities = await loadIdentities([user.id]);
  return { ok: true, message: mapOrderMessageRow(data, { order: orderRow, identities }) };
}

export async function markMyOrderThreadRead(orderId) {
  const user = await requireUser();
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id').eq('id', orderId).eq('store_id', STORE_ID).eq('buyer_user_id', user.id).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  const { error } = await supabaseAdmin.from('order_messages').update({ is_read: true }).eq('order_id', orderId).eq('recipient_role', 'buyer').eq('sender', 'admin');
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ============================================================================
// Dealer
// ============================================================================

export async function getMySales({ limit = 50 } = {}) {
  const user = await requireDealer();
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('store_id', STORE_ID)
    .eq('dealer_user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return shapeRows(data || [], { audience: 'dealer' });
}

async function getOwnedDealerOrder(orderId, dealerUserId) {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('dealer_user_id', dealerUserId)
    .maybeSingle();
  return error ? null : data;
}

async function cancelReservedOrder(orderId, { audience = 'buyer' } = {}) {
  const { data: cancelled, error } = await supabaseAdmin.rpc('cancel_kariv_order_before_payment', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
  });
  if (error) return { ok: false, error: error.message };
  if (!cancelled) return { ok: false, error: 'This order can no longer be cancelled automatically. Contact Kariv support.' };
  const { data: updated } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  return updated ? { ok: true, order: await shapeOrderDetail(updated, { audience }) } : { ok: false, error: 'Order not found.' };
}

export async function declineDealerOrder(orderId) {
  const user = await requireDealer();
  const orderRow = await getOwnedDealerOrder(orderId, user.id);
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.escrow_status !== 'pending_review' || orderRow.purchase_status !== 'awaiting_seller_confirmation') {
    return { ok: false, error: 'Only an order awaiting seller confirmation can be declined.' };
  }
  if (isRequest(orderRow)) return closeRequest(orderRow, 'dealer', user.id);
  return cancelReservedOrder(orderId, { audience: 'dealer' });
}

export async function acceptProtectedDealerOrder(orderId) {
  const user = await requireDealer();
  const orderRow = await getOwnedDealerOrder(orderId, user.id);
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route !== PURCHASE_ROUTES.ESCROW) {
    return { ok: false, error: 'Only a protected dealer order can use this acceptance action.' };
  }
  if (orderRow.escrow_status !== 'pending_review' || orderRow.purchase_status !== 'awaiting_seller_confirmation') {
    return { ok: false, error: 'This order is no longer awaiting your confirmation.' };
  }
  const { data: accepted, error: acceptanceError } = await supabaseAdmin.rpc('accept_kariv_protected_order', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_dealer_user_id: user.id,
  });
  if (acceptanceError || accepted !== true) {
    return { ok: false, error: acceptanceError?.message || 'Unable to accept this protected order.' };
  }
  const { data: updated } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).eq('dealer_user_id', user.id).maybeSingle();
  return updated ? { ok: true, order: await shapeOrderDetail(updated, { audience: 'dealer' }) } : { ok: false, error: 'Order not found.' };
}

export async function acceptDirectDealerOrder(orderId) {
  const user = await requireDealer();

  const { data: orderRow, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('dealer_user_id', user.id)
    .maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route !== PURCHASE_ROUTES.DEALER_DIRECT) {
    return { ok: false, error: 'Only a direct dealer order can be accepted with seller payment instructions.' };
  }
  if (orderRow.escrow_status !== 'pending_review' || orderRow.purchase_status !== 'awaiting_seller_confirmation') {
    return { ok: false, error: 'This order is no longer awaiting your confirmation.' };
  }
  const { data: accepted, error: acceptanceError } = await supabaseAdmin.rpc('accept_kariv_direct_order', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_dealer_user_id: user.id,
  });
  if (acceptanceError || accepted !== true) {
    return { ok: false, error: acceptanceError?.message || 'Unable to accept this order.' };
  }
  const { data: updated } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).eq('dealer_user_id', user.id).maybeSingle();
  return updated ? { ok: true, order: await shapeOrderDetail(updated, { audience: 'dealer' }) } : { ok: false, error: 'Order not found.' };
}

export async function confirmDirectDealerPaymentReceived(orderId) {
  const user = await requireDealer();
  const { data: orderRow, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('dealer_user_id', user.id)
    .maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route !== PURCHASE_ROUTES.DEALER_DIRECT) {
    return { ok: false, error: 'Only a direct dealer order can be confirmed by the seller.' };
  }
  if (orderRow.escrow_status !== 'dealer_accepted' || orderRow.purchase_status !== 'awaiting_payment') {
    return { ok: false, error: 'This order is not awaiting direct payment.' };
  }
  if (!orderRow.payment_reference) {
    return { ok: false, error: 'Wait for the buyer to submit payment proof before confirming receipt.' };
  }
  const { data: confirmed, error: confirmationError } = await supabaseAdmin.rpc('confirm_kariv_direct_payment_received', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_dealer_user_id: user.id,
  });
  if (confirmationError || confirmed !== true) {
    return { ok: false, error: confirmationError?.message || 'Unable to confirm this direct payment.' };
  }
  const { data: updated } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).eq('dealer_user_id', user.id).maybeSingle();
  return updated ? { ok: true, order: await shapeOrderDetail(updated, { audience: 'dealer' }) } : { ok: false, error: 'Order not found.' };
}

export async function shipDirectDealerOrder(orderId, trackingNumber) {
  const user = await requireDealer();
  const tracking = typeof trackingNumber === 'string' ? trackingNumber.trim() : '';
  if (tracking.length < 3 || tracking.length > 200) {
    return { ok: false, error: 'Provide a valid tracking number.' };
  }
  const { data: orderRow, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .eq('dealer_user_id', user.id)
    .maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route !== PURCHASE_ROUTES.DEALER_DIRECT) {
    return { ok: false, error: 'Only a direct dealer order can be shipped by the seller.' };
  }
  if (orderRow.escrow_status !== 'funds_secured' || orderRow.purchase_status !== 'paid') {
    return { ok: false, error: 'Confirm receipt of the direct payment before shipping.' };
  }
  const result = await transitionEscrow(orderRow, 'shipped', { tracking_number: tracking });
  if (!result.ok) return result;
  return { ok: true, order: await shapeOrderDetail(result.order, { audience: 'dealer' }) };
}

export async function shipProtectedDealerOrder(orderId, trackingNumber) {
  const user = await requireDealer();
  const tracking = typeof trackingNumber === 'string' ? trackingNumber.trim() : '';
  if (tracking.length < 3 || tracking.length > 200) return { ok: false, error: 'Provide a valid tracking number.' };
  const orderRow = await getOwnedDealerOrder(orderId, user.id);
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route !== PURCHASE_ROUTES.ESCROW) {
    return { ok: false, error: 'Only a protected dealer order can use this shipping action.' };
  }
  if (orderRow.escrow_status !== 'funds_secured' || orderRow.purchase_status !== 'paid') {
    return { ok: false, error: 'Protected funds must be confirmed before shipping.' };
  }
  const result = await transitionEscrow(orderRow, 'shipped', { tracking_number: tracking });
  if (!result.ok) return result;
  return { ok: true, order: await shapeOrderDetail(result.order, { audience: 'dealer' }) };
}

export async function getMyDealerOrderMessages({ limit = 200 } = {}) {
  const user = await requireDealer();
  const { data: myOrders } = await supabaseAdmin
    .from('orders').select('id, dealer_user_id').eq('store_id', STORE_ID).eq('dealer_user_id', user.id);
  const orders = myOrders || [];
  if (!orders.length) return [];
  const orderMap = new Map(orders.map(o => [o.id, o]));

  // Scoped to the dealer conversation only — mirrors getMyOrderMessages'
  // buyer scoping. recipient_role is what actually separates the two
  // two-party threads sharing this table; sender alone can't, since both
  // use sender:'admin' for the staff side. Only admin sees the full
  // three-way conversation.
  const { data, error } = await supabaseAdmin
    .from('order_messages').select('*').in('order_id', orders.map(o => o.id)).eq('recipient_role', 'dealer').in('sender', ['dealer', 'admin']).order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  const rows = data || [];
  const identities = await loadIdentities(rows.map(m => m.sender_user_id));
  return rows.map(m => mapOrderMessageRow(m, { order: orderMap.get(m.order_id), identities }));
}

export async function sendDealerOrderMessage(orderId, subject, message) {
  const user = await requireDealer();
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id, dealer_user_id').eq('id', orderId).eq('store_id', STORE_ID).eq('dealer_user_id', user.id).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };

  const { data, error } = await supabaseAdmin
    .from('order_messages')
    .insert({ order_id: orderId, sender: 'dealer', sender_user_id: user.id, recipient_role: 'dealer', subject, message, kind: 'message', is_read: false })
    .select().single();
  if (error) return { ok: false, error: error.message };

  const identities = await loadIdentities([user.id]);
  return { ok: true, message: mapOrderMessageRow(data, { order: orderRow, identities }) };
}

// Dealer can only delete their own sent messages — never staff's or (there
// isn't one, but hypothetically) a buyer's. Deletes the row outright, which
// also removes it from Dashboard Agent's staff-side thread view since this
// is a shared table — that's a deliberate product choice made with the
// operator, not an oversight.
export async function deleteDealerOrderMessage(messageId) {
  const user = await requireDealer();
  const { data: msg } = await supabaseAdmin
    .from('order_messages').select('id, order_id, sender, sender_user_id').eq('id', messageId).maybeSingle();
  if (!msg || msg.sender !== 'dealer' || msg.sender_user_id !== user.id) {
    return { ok: false, error: 'Message not found.' };
  }
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id').eq('id', msg.order_id).eq('store_id', STORE_ID).eq('dealer_user_id', user.id).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Message not found.' };

  const { error } = await supabaseAdmin.from('order_messages').delete().eq('id', messageId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function markMyDealerOrderThreadRead(orderId) {
  const user = await requireDealer();
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id').eq('id', orderId).eq('store_id', STORE_ID).eq('dealer_user_id', user.id).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  const { error } = await supabaseAdmin.from('order_messages').update({ is_read: true }).eq('order_id', orderId).eq('recipient_role', 'dealer').eq('sender', 'admin');
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ============================================================================
// Admin
// ============================================================================

function openRequest(query) {
  return query.eq('store_id', STORE_ID).eq('purchase_route', 'manual_review')
    .eq('purchase_policy_version', 4).eq('purchase_policy_snapshot->>origin', 'availability_request')
    .eq('purchase_status', 'awaiting_seller_confirmation').eq('escrow_status', 'pending_review')
    .eq('inventory_reserved', false).is('payment_reference', null);
}

const changedRequest = { ok: false, error: 'Diese Anfrage ist nicht mehr offen. Bitte aktualisieren Sie die Seite.' };

async function closeRequest(row, audience, actor) {
  if (!isRequest(row)) return changedRequest;
  const now = new Date().toISOString();
  let query = openRequest(supabaseAdmin.from('orders').update({
    escrow_status: 'cancelled', purchase_status: 'cancelled', updated_at: now,
    purchase_policy_snapshot: { ...row.purchase_policy_snapshot, closed_by: actor, closed_at: now, closed_role: audience },
  })).eq('id', row.id);
  if (audience === 'buyer') query = query.eq('buyer_user_id', actor);
  if (audience === 'dealer') query = query.eq('dealer_user_id', actor);
  const confirmedAt = row.purchase_policy_snapshot.confirmed_at;
  query = confirmedAt ? query.eq('purchase_policy_snapshot->>confirmed_at', confirmedAt)
    : query.is('purchase_policy_snapshot->>confirmed_at', null);
  const { data, error } = await query.select('*').maybeSingle();
  if (error || !data) return changedRequest;
  return { ok: true, order: await shapeOrderDetail(data, { audience, includePolicyAudit: audience === 'admin' }) };
}

export async function cancelAvailabilityRequest(orderId) {
  const admin = await requireAdmin();
  const { data } = await openRequest(supabaseAdmin.from('orders').select('*')).eq('id', orderId).maybeSingle();
  return closeRequest(data, 'admin', admin.id);
}

export async function confirmOrderAvailability(orderId, reference) {
  const admin = await requireAdmin();
  const note = typeof reference === 'string' ? reference.trim() : '';
  if (note.length < 3 || note.length > 100 || /[\x00-\x1f]|iban|[a-z]{2}\d{2}(?:\s*[a-z0-9]){11,30}/i.test(note)) {
    return { ok: false, error: 'Bitte geben Sie eine Bestätigungsreferenz ohne Bankdaten an (3–100 Zeichen).' };
  }
  const { data: row } = await openRequest(supabaseAdmin.from('orders').select('*')).eq('id', orderId).maybeSingle();
  if (!isRequest(row) || row.purchase_policy_snapshot.confirmed_at) return changedRequest;
  const { data: contact } = await supabaseAdmin.from('kariv_checkout_contacts').select('order_id')
    .eq('store_id', STORE_ID).eq('order_id', orderId).maybeSingle();
  if (!contact) return { ok: false, error: 'Kontaktdaten fehlen. Bitte prüfen Sie die Anfrage.' };
  const now = new Date().toISOString();
  const { data, error } = await openRequest(supabaseAdmin.from('orders').update({
    purchase_policy_snapshot: { ...row.purchase_policy_snapshot, confirmed_at: now, confirmed_by: admin.id, confirmation_reference: note },
    updated_at: now,
  })).eq('id', orderId).is('purchase_policy_snapshot->>confirmed_at', null).select('*').maybeSingle();
  if (error || !data) return changedRequest;
  return { ok: true, order: await shapeOrderDetail(data, { includePolicyAudit: true }) };
}

export async function getAdminOrders({ limit = 50, offset = 0, pendingAvailability = false } = {}) {
  await requireAdmin();
  const start = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  const size = Number.isSafeInteger(limit) ? Math.max(1, Math.min(limit, 100)) : 50;
  let query = supabaseAdmin.from('orders').select('*').eq('store_id', STORE_ID);
  if (pendingAvailability) query = openRequest(query);
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(start, start + size - 1);
  if (error) throw new Error(error.message);
  return shapeRows(data || [], { includePolicyAudit: true });
}

export async function getAdminOrder(orderId) {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || staged(data)) return null;
  return shapeOrderDetail(data, { includePolicyAudit: true });
}

export async function getAdminDashboardStats() {
  await requireAdmin();

  const [products, orders, customers, brands, recent] = await Promise.all([
    supabaseAdmin.from('products').select('id', { count: 'exact', head: true }).eq('store_id', STORE_ID),
    supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('store_id', STORE_ID),
    supabaseAdmin.from('customers').select('id', { count: 'exact', head: true }).eq('store_id', STORE_ID),
    supabaseAdmin.from('brands').select('id', { count: 'exact', head: true }).eq('store_id', STORE_ID),
    supabaseAdmin.from('orders').select('id, buyer_user_id, total_amount, escrow_status, purchase_status, purchase_policy_snapshot, purchase_policy_version, purchase_route, created_at')
      .eq('store_id', STORE_ID).order('created_at', { ascending: false }).limit(5),
  ]);

  const recentOrders = (recent.data || []).filter(row => !staged(row));
  const identities = await loadIdentities(recentOrders.map(o => o.buyer_user_id));

  return {
    products: products.count || 0,
    orders: orders.count || 0,
    customers: customers.count || 0,
    brands: brands.count || 0,
    recentOrders: recentOrders.map(o => ({
      id: o.id,
      customerName: identities.get(o.buyer_user_id)?.fullName || 'Unknown buyer',
      customerEmail: identities.get(o.buyer_user_id)?.email || '',
      totalAmount: o.total_amount,
      orderStatus: deriveOrderStatus(o.escrow_status, o.purchase_status),
    })),
  };
}

// ---- Escrow transitions — single enforcement choke point ----

async function transitionEscrow(orderRow, nextStatus, extraFields = {}) {
  if (isRequest(orderRow)) return { ok: false, error: 'Bitte verwenden Sie die Aktionen für Bestellanfragen.' };
  if (orderRow.purchase_route === PURCHASE_ROUTES.ESCROW && nextStatus === 'funds_released') {
    return { ok: false, error: 'Use the completed protected payout action with its bank reference.' };
  }
  if (orderRow.purchase_route === PURCHASE_ROUTES.ESCROW && orderRow.purchase_policy_version === 4 && nextStatus !== 'shipped') {
    return { ok: false, error: 'Use the dedicated protected order action for this step.' };
  }
  if (!isValidEscrowTransition(orderRow.escrow_status, nextStatus)) {
    return { ok: false, error: `Cannot move an order from "${orderRow.escrow_status}" to "${nextStatus}".` };
  }

  if (nextStatus === 'shipped') {
    const tracking = String(extraFields.tracking_number || orderRow.tracking_number || '').trim();
    if (tracking.length < 3 || tracking.length > 200) {
      return { ok: false, error: 'Add a valid tracking number before marking this order as shipped.' };
    }
    extraFields = { ...extraFields, tracking_number: tracking };
  }

  if (nextStatus === 'funds_released') {
    const { data: openDisputes, error: disputeCheckError } = await supabaseAdmin
      .from('disputes').select('id').eq('order_id', orderRow.id).in('status', ['open', 'under_review']);
    if (disputeCheckError) return { ok: false, error: 'Unable to verify dispute status. The order was not completed.' };
    if (openDisputes?.length) {
      return { ok: false, error: 'This order has an open dispute — resolve it before releasing funds.' };
    }
  }

  const shippingStatus =
    nextStatus === 'shipped' ? 'shipped' :
    (nextStatus === 'verified' || nextStatus === 'funds_released') ? 'delivered' :
    orderRow.shipping_status;

  const purchaseStatus =
    nextStatus === 'pending_review' ? 'awaiting_seller_confirmation' :
    nextStatus === 'dealer_accepted' ? 'awaiting_payment' :
    nextStatus === 'funds_secured' ? 'paid' :
    nextStatus === 'shipped' ? 'shipped' :
    nextStatus === 'verified' ? 'delivered' :
    nextStatus === 'funds_released' ? 'completed' :
    nextStatus === 'cancelled' ? 'cancelled' :
    orderRow.purchase_status;

  const transitionFields = {
    escrow_status: nextStatus,
    purchase_status: purchaseStatus,
    shipping_status: shippingStatus,
    updated_at: new Date().toISOString(),
    ...(nextStatus === 'verified' && !orderRow.delivery_confirmed_at
      ? { delivery_confirmed_at: new Date().toISOString() }
      : {}),
    ...(nextStatus === 'funds_secured' ? { inventory_reserved: false } : {}),
    ...(nextStatus === 'funds_secured' ? { reservation_expires_at: null } : {}),
    ...extraFields,
  };

  const { data, error } = await supabaseAdmin
    .from('orders')
    .update(transitionFields)
    .eq('id', orderRow.id)
    .eq('store_id', STORE_ID)
    .eq('escrow_status', orderRow.escrow_status) // optimistic-concurrency guard
    .select()
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: 'This order was just updated elsewhere — please refresh and try again.' };
  return { ok: true, order: data };
}

export async function updateEscrowStatus(orderId, nextStatus) {
  await requireAdmin();
  const { data: orderRow, error } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  const result = await transitionEscrow(orderRow, nextStatus);
  if (!result.ok) return result;
  return { ok: true, order: await shapeOrderDetail(result.order) };
}

export async function recordProtectedDeposit(orderId, reference) {
  const admin = await requireAdmin();
  const { data, error } = await supabaseAdmin.rpc('record_kariv_escrow_deposit', {
    p_store_id: STORE_ID, p_order_id: orderId, p_reference: String(reference || '').trim(), p_recorded_by: admin.id,
  });
  if (error || !data) return { ok: false, error: 'Check the incoming bank reference and order payment status.' };
  return { ok: true, order: await getAdminOrder(orderId) };
}

export async function releaseReconciledUnpaidReservation(orderId, reference) {
  const admin = await requireAdmin();
  const { data, error } = await supabaseAdmin.rpc('release_kariv_unpaid_escrow_reservation', {
    p_store_id: STORE_ID, p_order_id: orderId, p_recorded_by: admin.id, p_reference: String(reference || '').trim(),
  });
  if (error || !data) return { ok: false, error: 'Verify the balance, unreviewed transfers and reservation expiry before releasing this watch.' };
  return { ok: true, order: await getAdminOrder(orderId) };
}

export async function confirmBuyerInspection(orderId) {
  const buyer = await getOrderBuyer(orderId);
  if (!buyer) return { ok: false, error: 'Bestellung nicht gefunden.' };
  const { data, error } = await supabaseAdmin.rpc('confirm_kariv_buyer_inspection', {
    p_store_id: STORE_ID, p_order_id: orderId, p_buyer_user_id: buyer.id,
  });
  if (error || !data) return { ok: false, error: 'Die Bestellung kann derzeit nicht bestätigt werden. Bitte prüfen Sie den Liefer- und Fallstatus.' };
  const { data: sale, error: readError } = await supabaseAdmin.from('orders').select('*')
    .eq('id', orderId).eq('store_id', STORE_ID).eq('buyer_user_id', buyer.id).maybeSingle();
  return sale && !readError ? { ok: true, order: await shapeOrderDetail(sale) } : { ok: false, error: 'Bitte laden Sie die Bestellung erneut.' };
}

export async function completeProtectedPayout(orderId, financialReference) {
  const admin = await requireAdmin();
  const reference = typeof financialReference === 'string' ? financialReference.trim() : '';
  if (reference.length < 3 || reference.length > 250) {
    return { ok: false, error: 'Enter the completed bank or payment-provider payout reference.' };
  }

  const { data: orderRow, error } = await supabaseAdmin
    .from('orders').select('id, purchase_route').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route !== PURCHASE_ROUTES.ESCROW) {
    return { ok: false, error: 'Only a protected order can record a Kariv dealer payout.' };
  }

  const { data: completed, error: completionError } = await supabaseAdmin.rpc('complete_kariv_order_after_review', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_financial_reference: reference,
    p_recorded_by: admin.id,
  });
  if (completionError) return { ok: false, error: completionError.message };
  if (!completed) return { ok: false, error: 'The inspection period has not ended or an open dispute is blocking payout.' };

  const { data: completedOrder } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  return completedOrder
    ? { ok: true, order: await shapeOrderDetail(completedOrder) }
    : { ok: false, error: 'Order not found.' };
}

export async function rejectPaymentProof({ orderId, reason, cancelOrder = false }) {
  const admin = await requireAdmin();
  const normalizedReason = typeof reason === 'string' ? reason.trim() : '';
  if (normalizedReason.length < 5 || normalizedReason.length > 1000) {
    return { ok: false, error: 'Explain clearly why the payment proof was rejected (5–1,000 characters).' };
  }

  const { data: rejected, error } = await supabaseAdmin.rpc('reject_kariv_payment_proof', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_recorded_by: admin.id,
    p_reason: normalizedReason,
    p_cancel_order: cancelOrder === true,
  });
  if (error) return { ok: false, error: error.message };
  if (rejected !== true) return { ok: false, error: 'This order no longer has a payment proof awaiting review.' };

  const { data: updated, error: readError } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('store_id', STORE_ID)
    .maybeSingle();
  if (readError || !updated) return { ok: false, error: readError?.message || 'The proof decision was saved but the order could not be refreshed.' };
  return { ok: true, order: await shapeOrderDetail(updated, { includePolicyAudit: true }) };
}

export async function refundOrderBeforeDelivery({ orderId, financialReference, notes = '' }) {
  const admin = await requireAdmin();
  const reference = typeof financialReference === 'string' ? financialReference.trim() : '';
  const normalizedNotes = typeof notes === 'string' ? notes.trim() : '';
  if (reference.length < 3 || reference.length > 250) {
    return { ok: false, error: 'Complete the refund first, then enter its bank or payment-provider reference.' };
  }
  if (normalizedNotes.length > 2000) return { ok: false, error: 'Refund notes must be under 2,000 characters.' };

  const { data: refunded, error } = await supabaseAdmin.rpc('refund_kariv_order_before_delivery', {
    p_store_id: STORE_ID,
    p_order_id: orderId,
    p_financial_reference: reference,
    p_notes: normalizedNotes || null,
    p_recorded_by: admin.id,
  });
  if (error) return { ok: false, error: error.message };
  if (!refunded) return { ok: false, error: 'This order is no longer eligible for the pre-delivery refund workflow.' };

  const { data: updated } = await supabaseAdmin
    .from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  return updated ? { ok: true, order: await shapeOrderDetail(updated) } : { ok: false, error: 'Order not found.' };
}

export async function updateTrackingNumber(orderId, trackingNumber) {
  await requireAdmin();
  const tracking = typeof trackingNumber === 'string' ? trackingNumber.trim() : '';
  if (tracking.length < 3 || tracking.length > 200) {
    return { ok: false, error: 'Provide a valid tracking number.' };
  }
  const { data, error } = await supabaseAdmin
    .from('orders').update({ tracking_number: tracking, updated_at: new Date().toISOString() }).eq('id', orderId).eq('store_id', STORE_ID).select().maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: 'Order not found.' };
  return { ok: true, order: await shapeOrderDetail(data) };
}

export async function confirmCourierDelivery(orderId, reference, deliveredAt) {
  const admin = await requireAdmin();
  const { data: orderRow, error } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (error || !orderRow) return { ok: false, error: 'Order not found.' };
  if (orderRow.purchase_route === PURCHASE_ROUTES.ESCROW && orderRow.purchase_policy_version === 4) {
    const timestamp = Date.parse(deliveredAt);
    if (!Number.isFinite(timestamp)) return { ok: false, error: 'Enter the verified carrier delivery date and time.' };
    const { data, error: deliveryError } = await supabaseAdmin.rpc('record_kariv_escrow_delivery', {
      p_store_id: STORE_ID, p_order_id: orderId, p_recorded_by: admin.id,
      p_reference: String(reference || '').trim(), p_delivered_at: new Date(timestamp).toISOString(),
    });
    if (deliveryError || !data) return { ok: false, error: 'Check the carrier evidence, tracking and actual delivery time.' };
    return { ok: true, order: await getAdminOrder(orderId) };
  }
  const result = await transitionEscrow(orderRow, 'verified', { delivery_confirmed_at: new Date().toISOString() });
  if (!result.ok) return result;
  return { ok: true, order: await shapeOrderDetail(result.order) };
}

// Scoped to recipient_role='buyer' throughout — our own /admin's message
// UI was built buyer-only (hardcoded buyer-name labeling, no dealer
// distinction) and predates dealer messaging entirely. Dealer<->staff
// conversations now live on Dashboard Agent's own tool, not here.
export async function getAdminOrderMessages(orderId) {
  await requireAdmin();
  const { data: orderRow } = await supabaseAdmin.from('orders').select('id, buyer_user_id').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (!orderRow) return [];
  const { data, error } = await supabaseAdmin
    .from('order_messages').select('*').eq('order_id', orderId).eq('recipient_role', 'buyer').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  const rows = data || [];
  const identities = await loadIdentities(rows.map(m => m.sender_user_id).concat([orderRow.buyer_user_id]));
  return rows.map(m => mapOrderMessageRow(m, { order: orderRow, identities }));
}

export async function getAdminMessagesOverview({ limit = 200 } = {}) {
  await requireAdmin();
  const { data: orders } = await supabaseAdmin.from('orders').select('id, buyer_user_id').eq('store_id', STORE_ID);
  const rows2 = orders || [];
  if (!rows2.length) return [];
  const orderMap = new Map(rows2.map(o => [o.id, o]));

  const { data, error } = await supabaseAdmin
    .from('order_messages').select('*').in('order_id', rows2.map(o => o.id)).eq('recipient_role', 'buyer').order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  const rows = data || [];
  const identities = await loadIdentities(rows.map(m => m.sender_user_id).concat(rows2.map(o => o.buyer_user_id)));
  return rows.map(m => mapOrderMessageRow(m, { order: orderMap.get(m.order_id), identities }));
}

export async function adminReplyToOrder(orderId, subject, message) {
  const admin = await requireAdmin();
  const { data: orderRow } = await supabaseAdmin.from('orders').select('id, buyer_user_id').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };

  const { data, error } = await supabaseAdmin
    .from('order_messages')
    .insert({ order_id: orderId, sender: 'admin', sender_user_id: admin.id, recipient_role: 'buyer', subject, message, kind: 'message', is_read: false })
    .select().single();
  if (error) return { ok: false, error: error.message };

  const identities = await loadIdentities([admin.id, orderRow.buyer_user_id]);
  return { ok: true, message: mapOrderMessageRow(data, { order: orderRow, identities }) };
}

export async function requestJustification(orderId, subject, message) {
  const admin = await requireAdmin();
  const { data: orderRow } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };

  const { error } = await supabaseAdmin
    .from('order_messages')
    .insert({ order_id: orderId, sender: 'admin', sender_user_id: admin.id, recipient_role: 'buyer', subject, message, kind: 'justification_request', is_read: false });
  if (error) return { ok: false, error: error.message };

  return { ok: true, order: await shapeOrderDetail(orderRow) };
}

export async function markAdminOrderThreadRead(orderId) {
  await requireAdmin();
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (!orderRow) return { ok: false, error: 'Order not found.' };
  const { error } = await supabaseAdmin.from('order_messages').update({ is_read: true }).eq('order_id', orderId).eq('recipient_role', 'buyer').eq('sender', 'buyer');
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function getAdminOrderDispute(orderId) {
  await requireAdmin();
  const { data: orderRow } = await supabaseAdmin
    .from('orders').select('id').eq('id', orderId).eq('store_id', STORE_ID).maybeSingle();
  if (!orderRow) return null;
  const { data, error } = await supabaseAdmin
    .from('disputes').select('*').eq('order_id', orderId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const { data: financialEvent, error: financialEventError } = await supabaseAdmin
    .from('order_financial_events')
    .select('event_type, purchase_route, amount, currency, external_reference, recorded_by, created_at')
    .eq('store_id', STORE_ID)
    .eq('order_id', orderId)
    .eq('dispute_id', data.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (financialEventError) throw new Error(financialEventError.message);

  return {
    ...mapDisputeRowForAdmin(data),
    financialEvent: financialEvent ? {
      eventType: financialEvent.event_type,
      purchaseRoute: financialEvent.purchase_route,
      amount: financialEvent.amount,
      currency: financialEvent.currency,
      externalReference: financialEvent.external_reference,
      recordedBy: financialEvent.recorded_by,
      createdAt: financialEvent.created_at,
    } : null,
  };
}

export async function resolveDispute({ disputeId, outcome, mediatorNotes, financialReference }) {
  const admin = await requireAdmin();
  const protectedCase = ['protected_refund','resume_inspection'].includes(outcome);
  if (!protectedCase && !['release_funds', 'refund', 'close_order'].includes(outcome)) return { ok: false, error: 'Invalid dispute outcome.' };
  const normalizedFinancialReference = typeof financialReference === 'string' ? financialReference.trim() : '';
  if (['release_funds', 'refund', 'protected_refund'].includes(outcome) && normalizedFinancialReference.length < 3) {
    return { ok: false, error: 'Enter the completed refund or payout transaction reference before resolving this dispute.' };
  }
  if (normalizedFinancialReference.length > 250) {
    return { ok: false, error: 'The completed transaction reference must be 250 characters or fewer.' };
  }
  const { data, error } = await supabaseAdmin.rpc(protectedCase ? 'review_kariv_protected_case' : 'resolve_kariv_order_dispute', {
    p_store_id: STORE_ID,
    p_dispute_id: disputeId,
    p_outcome: outcome === 'protected_refund' ? 'refund' : outcome,
    p_financial_reference: normalizedFinancialReference,
    p_mediator_notes: typeof mediatorNotes === 'string' ? mediatorNotes.trim() : '',
    p_resolved_by: admin.id,
  });
  if (error || data !== true) return { ok: false, error: error?.message || 'The dispute could not be resolved.' };
  return { ok: true };
}
