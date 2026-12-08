'use server';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/serverAuth';
import { STORE_ID } from '@/lib/supabaseData';
import { loadVerifiedMarketplaceDealers, verifiedApplications } from '@/lib/marketplaceDealers';
import { COMPANY_DETAILS } from '@/lib/companyDetails';

const COMPLIANCE_STATUSES = new Set(['clear', 'review', 'suspended']);
const REFUND_STATUSES = new Set(['clear', 'overdue']);
const PLATFORM_PAYMENT_ROUTES = new Set(['kariv_direct', 'escrow']);

function shapePolicy(row) {
  return {
    dealerUserId: row.dealer_user_id,
    tier: row.tier,
    activatedAt: row.activated_at,
    reactivatedAt: row.reactivated_at,
    directSalesEnabled: !!row.direct_sales_enabled,
    directLimitEur: row.direct_limit_eur == null ? null : Number(row.direct_limit_eur),
    escrowEnabled: row.escrow_enabled !== false,
    complianceStatus: row.compliance_status,
    refundStatus: row.refund_status,
    sellerVerified: !!row.seller_verified,
    underwritten: !!row.underwritten,
    paymentBeneficiaryName: row.payment_beneficiary_name || '',
    paymentIban: row.payment_iban || '',
    paymentBic: row.payment_bic || '',
    paymentBankName: row.payment_bank_name || '',
    paymentDetailsVerified: !!row.payment_details_verified_at,
    paymentDetailsVerifiedAt: row.payment_details_verified_at || null,
    policyRevision: Number(row.policy_revision || 0),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by || '',
  };
}

function defaultPolicy(dealerUserId, activatedAt = null) {
  return {
    dealerUserId,
    tier: 'probationary',
    activatedAt,
    reactivatedAt: null,
    directSalesEnabled: false,
    directLimitEur: null,
    escrowEnabled: true,
    complianceStatus: 'clear',
    refundStatus: 'clear',
    sellerVerified: false,
    underwritten: false,
    paymentBeneficiaryName: '',
    paymentIban: '',
    paymentBic: '',
    paymentBankName: '',
    paymentDetailsVerified: false,
    paymentDetailsVerifiedAt: null,
    policyRevision: 0,
    updatedAt: null,
    updatedBy: '',
  };
}

function shapePaymentDestination(row, route) {
  return {
    purchaseRoute: route,
    beneficiaryName: row?.beneficiary_name || '',
    iban: row?.iban || '',
    bic: row?.bic || '',
    bankName: row?.bank_name || '',
    verified: !!row?.verified_at,
    verifiedAt: row?.verified_at || null,
    updatedAt: row?.updated_at || null,
  };
}

export async function listPlatformPaymentDestinations() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from('store_payment_destinations')
    .select('*')
    .eq('store_id', STORE_ID)
    .in('purchase_route', [...PLATFORM_PAYMENT_ROUTES]);
  if (error) throw new Error(error.message);
  const byRoute = new Map((data || []).map((row) => [row.purchase_route, row]));
  return [...PLATFORM_PAYMENT_ROUTES].map((route) => shapePaymentDestination(byRoute.get(route), route));
}

function validEscrowIban(iban) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, ch => String(ch.charCodeAt(0) - 55));
  return BigInt(digits) % 97n === 1n;
}

export async function updatePlatformPaymentDestination(input) {
  const admin = await requireAdmin();
  const purchaseRoute = input?.purchaseRoute;
  if (!PLATFORM_PAYMENT_ROUTES.has(purchaseRoute)) return { ok: false, error: 'Invalid payment route.' };

  const beneficiaryName = typeof input?.beneficiaryName === 'string' ? input.beneficiaryName.trim() : '';
  const iban = typeof input?.iban === 'string' ? input.iban.replace(/\s+/g, '').toUpperCase() : '';
  const bic = typeof input?.bic === 'string' ? input.bic.replace(/\s+/g, '').toUpperCase() : '';
  const bankName = typeof input?.bankName === 'string' ? input.bankName.trim() : '';
  const verified = input?.verified === true;
  if (purchaseRoute === 'escrow' && verified && (
    beneficiaryName.toLowerCase().replace(/[\s.]/g, '') !== COMPANY_DETAILS.legalName.toLowerCase().replace(/[\s.]/g, '') ||
    !validEscrowIban(iban)
  )) return { ok: false, error: 'Bitte das Konto von Kariv Glamour s.r.o. und die IBAN prüfen.' };
  if (verified && (
    !beneficiaryName ||
    !/^[A-Z]{2}[A-Z0-9]{13,32}$/.test(iban) ||
    !bankName ||
    (bic && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(bic))
  )) {
    return { ok: false, error: 'Verification requires a beneficiary, valid IBAN, bank name, and (when provided) a valid BIC/SWIFT.' };
  }

  const row = {
    store_id: STORE_ID,
    purchase_route: purchaseRoute,
    beneficiary_name: beneficiaryName || null,
    iban: iban || null,
    bic: bic || null,
    bank_name: bankName || null,
    verified_at: verified ? new Date().toISOString() : null,
    verified_by: verified ? admin.id : null,
    updated_at: new Date().toISOString(),
    updated_by: admin.id,
  };
  const destinations = supabaseAdmin.from('store_payment_destinations');
  let write;
  if (purchaseRoute !== 'escrow') {
    write = destinations.upsert(row, { onConflict: 'store_id,purchase_route' });
  } else if (input.updatedAt) {
    write = destinations.update(row).eq('store_id', STORE_ID).eq('purchase_route', purchaseRoute)
      .eq('updated_at', input.updatedAt);
  } else {
    write = destinations.insert(row);
  }
  const { data, error } = await write.select().maybeSingle();
  if (error?.code === '23505' || (!error && !data)) {
    return { ok: false, error: 'Die Kontodaten wurden inzwischen geändert. Bitte neu laden.' };
  }
  if (error) return { ok: false, error: 'Die Kontodaten konnten nicht gespeichert werden.' };

  for (const prefix of ['', '/de']) {
    revalidatePath(`${prefix}/admin/dealer-purchase-rules`);
    revalidatePath(`${prefix}/shop`);
  }
  return { ok: true, destination: shapePaymentDestination(data, purchaseRoute) };
}

async function dealerRows(table, columns) {
  const rows = [];
  let after;
  while (true) {
    let query = supabaseAdmin.from(table).select(columns).eq('store_id', STORE_ID).order('id').limit(250);
    if (after) query = query.gt('id', after);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
    after = data[data.length - 1].id;
  }
}

export async function listDealerPurchasePolicies() {
  await requireAdmin();
  const [store, applications, profiles] = await Promise.all([
    supabaseAdmin.from('stores').select('owner_user_id').eq('id', STORE_ID).single(),
    dealerRows('dealer_applications', 'id,dealer_user_id,company_name,status,created_at'),
    dealerRows('dealer_commerce_profiles', 'id,dealer_user_id,direct_sales_enabled'),
  ]);
  if (store.error) throw store.error;
  const approved = verifiedApplications(applications, store.data?.owner_user_id);
  const settings = new Map(profiles.map((p) => [p.dealer_user_id, p]));
  const dealers = new Set([...approved.keys(), ...settings.keys()]);
  return [...dealers].map((id) => ({
    dealerUserId: id,
    companyName: approved.get(id)?.company_name || id,
    hasApprovedApplication: approved.has(id),
    directSalesEnabled: settings.get(id)?.direct_sales_enabled === true,
  })).sort((a, b) => a.companyName.localeCompare(b.companyName));
}

export async function getDealerPurchasePolicy(dealerUserId) {
  await requireAdmin();
  const { data, error } = await supabaseAdmin.from('dealer_commerce_profiles').select('*')
    .eq('store_id', STORE_ID).eq('dealer_user_id', dealerUserId).maybeSingle();
  if (error) throw error;
  return data ? shapePolicy(data) : defaultPolicy(dealerUserId);
}

export async function updateDealerPurchasePolicy(input) {
  const admin = await requireAdmin();
  const dealerUserId = input?.dealerUserId;
  if (typeof dealerUserId !== 'string' || !dealerUserId || /\s/.test(dealerUserId)
    || !Number.isSafeInteger(input.policyRevision) || input.policyRevision < 0) {
    return { ok: false, error: 'Händler oder geladener Datenstand ungültig.' };
  }
  const { complianceStatus, refundStatus, directSalesEnabled, sellerVerified, paymentDetailsVerified } = input;
  if (!COMPLIANCE_STATUSES.has(complianceStatus) || !REFUND_STATUSES.has(refundStatus)
    || [directSalesEnabled, sellerVerified, paymentDetailsVerified].some((v) => typeof v !== 'boolean')) {
    return { ok: false, error: 'Bitte prüfen Sie die Freigaben und den Prüfstatus.' };
  }
  const field = (key) => typeof input[key] === 'string' ? input[key].trim() : '';
  const bank = {
    payment_beneficiary_name: field('paymentBeneficiaryName') || null,
    payment_bank_name: field('paymentBankName') || null,
    payment_iban: field('paymentIban').replace(/\s+/g, '').toUpperCase() || null,
    payment_bic: field('paymentBic').replace(/\s+/g, '').toUpperCase() || null,
  };
  if (paymentDetailsVerified && (!bank.payment_beneficiary_name || !bank.payment_bank_name ||
    !/^[A-Z]{2}[A-Z0-9]{13,32}$/.test(bank.payment_iban || '') ||
    (bank.payment_bic && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(bank.payment_bic)))) {
    return { ok: false, error: 'Kontoinhaber, Bank und gültige IBAN sind erforderlich. Prüfen Sie auch eine angegebene BIC.' };
  }
  const conflict = { ok: false, error: 'Die Händlerdaten wurden inzwischen geändert. Bitte neu laden und erneut prüfen.' };
  const [approved, before] = await Promise.all([
    loadVerifiedMarketplaceDealers(supabaseAdmin, STORE_ID, [dealerUserId]),
    supabaseAdmin.from('dealer_commerce_profiles').select('*')
      .eq('store_id', STORE_ID).eq('dealer_user_id', dealerUserId).maybeSingle(),
  ]);
  if (before.error) throw before.error;
  const existing = before.data;
  if (input.policyRevision !== Number(existing?.policy_revision || 0)) return conflict;
  if (!approved.has(dealerUserId) && (!existing || directSalesEnabled)) {
    return { ok: false, error: 'Nur freigegebene Händler dürfen Direktzahlungen erhalten.' };
  }
  if (directSalesEnabled && (!sellerVerified || !paymentDetailsVerified || complianceStatus !== 'clear' || refundStatus !== 'clear')) {
    return { ok: false, error: 'Eine Direktzahlung erfordert geprüfte Händler- und Bankdaten und darf keiner Zahlungssperre unterliegen.' };
  }
  const bankUnchanged = existing && Object.entries(bank).every(([key, value]) => existing[key] === value);
  const retainVerification = bankUnchanged && existing.payment_details_verified_at && paymentDetailsVerified;
  const now = new Date().toISOString();
  const updates = {
    ...bank,
    direct_sales_enabled: directSalesEnabled,
    seller_verified: sellerVerified,
    compliance_status: complianceStatus,
    refund_status: refundStatus,
    payment_details_verified_at: retainVerification ? existing.payment_details_verified_at : paymentDetailsVerified ? now : null,
    payment_details_verified_by: retainVerification ? existing.payment_details_verified_by : paymentDetailsVerified ? admin.id : null,
  };
  if (existing && Object.entries(updates).every(([key, value]) => existing[key] === value)) {
    return { ok: true, policy: shapePolicy(existing) };
  }
  const fields = { ...updates, updated_by: admin.id, updated_at: now };
  const profiles = supabaseAdmin.from('dealer_commerce_profiles');
  const write = existing
    ? profiles.update(fields).eq('store_id', STORE_ID).eq('dealer_user_id', dealerUserId).eq('policy_revision', input.policyRevision)
    : profiles.insert({ ...fields, store_id: STORE_ID, dealer_user_id: dealerUserId });
  const { data, error } = await write.select().maybeSingle();
  if (error?.code === '23505' || (!error && !data)) return conflict;
  if (error) return { ok: false, error: 'Die Zahlungsdaten konnten nicht gespeichert werden.' };
  revalidatePath('/de/admin/dealer-purchase-rules');
  return { ok: true, policy: shapePolicy(data) };
}
