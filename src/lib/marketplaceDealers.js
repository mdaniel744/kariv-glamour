// Content from ECOM can use either assignment column. Ignore blank legacy
// fields but never guess between two different sellers for the same watch.
export function resolveListingDealerId(product = {}) {
  if (!product) return null;
  const ids = [product.dealer_id, product.dealer_user_id, product.dealerId]
    .filter((value) => value != null && !(typeof value === 'string' && !value.trim()));
  if (!ids.length || ids.some((id) => typeof id !== 'string' || /\s/.test(id) || id !== ids[0])) return null;
  return ids[0];
}

export const PUBLIC_DEALER_BATCH_SIZE = 50;

// Temporary public offer holds. Use immutable offer IDs, never model numbers.
// Remove individual entries only after the dealer has reconciled the listing.
// This leaves inventory, editor access and existing order records untouched.
const OFFER_REVIEW_HOLDS = new Set([
  'cacafa00-9e0f-40e9-b67e-57fe011aad36', // IW500107 — confirm price and evidence for service history.
  '4cacce1b-7463-46c9-846a-b97e0841a87a', // Q622656J — reconcile condition and dial colour.
]);

export function isOfferUnderReview(id) {
  return typeof id === 'string' && OFFER_REVIEW_HOLDS.has(id.trim().toLowerCase());
}

// Reject obvious field mix-ups. Passing this check does not establish the
// dealer's identity. ECOM still has to review the trader's documentation.
export function isUsableDealerName(value) {
  if (typeof value !== 'string') return false;
  const name = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  if (name.length > 256 || !/\p{L}/u.test(name) || /@|^https?:\/\/|^www\./iu.test(name)) return false;
  const streetFirst = /^\d+[a-z]?\s*,?\s+(?:quai|rue|avenue|boulevard|place|cours|allée|chemin|route|via|calle)\b/iu;
  const streetLast = /(?:straße|strasse|str\.|platz|gasse|weg|allee|ring|damm|ufer|chaussee|quai)\s+\d+[a-z]?(?:$|[ ,/-])/iu;
  const numberedStreet = /^\d+[a-z]?\s+.+\s(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|drive|blvd\.?|way)(?:$|[ ,])/iu;
  const postalAddress = /(?:^|\d[a-z]?,\s*)(?:[a-z]{1,2}-)?\d{4,6}\s+\p{L}/iu;
  return ![streetFirst, streetLast, numberedStreet, postalAddress].some(pattern => pattern.test(name));
}

// Public profile URLs may come from older, unstructured dealer records.
export function publicDealerWebsite(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return '';
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || !url.hostname.includes('.')) return '';
    return url.href;
  } catch {
    return '';
  }
}

function applicationTime(value) {
  const millis = Date.parse(value);
  if (!Number.isFinite(millis)) return null;
  // Postgres timestamps retain microseconds; Date.parse only retains milliseconds.
  const fraction = /\.(\d+)/.exec(value)?.[1] || '';
  return BigInt(millis) * 1000n + BigInt(fraction.padEnd(6, '0').slice(3, 6));
}

// Also used by the offline inventory snapshot. Both paths classify the same
// most recent application, including contradictory equal-time decisions.
export function verifiedApplications(rows, owner) {
  if (!owner?.trim()) throw new Error('Unable to verify the marketplace owner.');
  const latest = new Map();
  const invalidTime = new Set();
  for (const row of rows) {
    const id = row.dealer_user_id;
    const time = applicationTime(row.created_at);
    if (time == null) {
      invalidTime.add(id);
      continue;
    }
    const prior = latest.get(id);
    const eligible = row.status === 'approved' && isUsableDealerName(row.company_name);
    if (!prior || time > prior.time) latest.set(id, { time, eligible, row });
    else if (time === prior.time && (!eligible || !prior.eligible || prior.row.company_name.trim() !== row.company_name.trim())) prior.eligible = false;
  }
  const approved = new Map();
  for (const [id, state] of latest) {
    if (id && id !== owner.trim() && state.eligible && !invalidTime.has(id)) approved.set(id, state.row);
  }
  return approved;
}

export async function loadVerifiedMarketplaceDealers(client, storeId, dealerIds) {
  const ids = [...new Set(dealerIds)].filter((id) => typeof id === 'string' && id && !/\s/.test(id));
  const approved = new Map();
  if (!ids.length) return approved;
  if (!client) throw new Error('Dealer verification is currently unavailable.');
  const store = await client.from('stores').select('owner_user_id').eq('id', storeId).single();
  if (store.error) throw store.error;
  const owner = store.data?.owner_user_id?.trim();
  if (!owner) throw new Error('Unable to verify the marketplace owner.');

  const independentIds = ids.filter((id) => id !== owner);
  for (let start = 0; start < independentIds.length; start += PUBLIC_DEALER_BATCH_SIZE) {
    const batch = independentIds.slice(start, start + PUBLIC_DEALER_BATCH_SIZE);
    const applications = [];
    let offset = 0;
    while (true) {
      const { data, error, count } = await client.from('dealer_applications')
        .select('id, dealer_user_id, status, company_name, created_at, reviewed_at', { count: 'exact' })
        .eq('store_id', storeId).in('dealer_user_id', batch).order('id').range(offset, offset + 499);
      if (error) throw error;
      if (!Array.isArray(data)) throw new Error('Incomplete dealer verification response.');
      if (!data.length) {
        if (count != null && offset < count) throw new Error('Incomplete dealer verification response.');
        break;
      }
      applications.push(...data);
      offset += data.length;
      if (count != null && offset >= count) break;
    }
    for (const [id, row] of verifiedApplications(applications, owner)) approved.set(id, row);
  }
  return approved;
}
