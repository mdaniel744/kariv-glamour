'use server';

import { supabaseAdmin } from '../lib/supabaseAdmin.js';
import { STORE_ID } from '../lib/supabaseData.js';
import { loadVerifiedMarketplaceDealers, PUBLIC_DEALER_BATCH_SIZE } from '../lib/marketplaceDealers.js';

// The application rows and store owner's identity stay on the server. Return
// only the same business identifiers and names shown on public dealer profiles.
export async function getPublicCatalogDealers(ids) {
  if (!Array.isArray(ids) || ids.length > PUBLIC_DEALER_BATCH_SIZE) return [];
  const validIds = ids.filter((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(id));
  try {
    const dealers = await loadVerifiedMarketplaceDealers(supabaseAdmin, STORE_ID, validIds);
    return Array.from(dealers, ([id, row]) => [id, row.company_name.trim()]);
  } catch (error) {
    console.error('Public dealer verification failed:', error?.message);
    throw new Error('Dealer verification is currently unavailable.');
  }
}
