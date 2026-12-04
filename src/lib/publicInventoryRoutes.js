import 'server-only';
import { cache } from 'react';
import { supabase, STORE_ID } from './supabaseData.js';
import { supabaseAdmin } from './supabaseAdmin.js';
import { loadFilteredCatalogRows } from './catalogQueries.js';
import { loadCatalogTranslations } from './catalogTranslations.js';
import { slugify } from './slug.js';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu;

// Find exact stored segments without reading every product or its prose.
// Selecting matched translation IDs is sufficient here. The latest slug and
// the current listing are re-read before choosing or returning an item.
export async function exactRouteCandidates(slugs) {
  const distinct = [...new Set(slugs.filter(Boolean))];
  const ids = new Set(distinct.filter(slug => uuid.test(slug)));
  for (let start = 0; start < distinct.length; start += 20) {
    const batch = distinct.slice(start, start + 20);
    const [neutral, translated] = await Promise.all([
      loadFilteredCatalogRows(supabase, STORE_ID, 'products', { isPublished: true, slug: batch }, {}, 'id'),
      loadCatalogTranslations(supabaseAdmin, STORE_ID, 'product', null, ['slug'], batch),
    ]);
    for (const product of neutral) ids.add(product.id);
    for (const id of Object.keys(translated)) ids.add(id);
  }
  return ids;
}

function add(map, slug, id) {
  if (!slug) return;
  if (!map.has(slug)) map.set(slug, new Set());
  map.get(slug).add(id);
}

// Only a historical title-based URL needs a scan: its ASCII-normalized
// display name was never stored in a queryable slug column.
export const historicalTitleIndex = cache(async () => {
  const [rows, translations] = await Promise.all([
    loadFilteredCatalogRows(supabase, STORE_ID, 'products', { isPublished: true }, {}, 'id,name'),
    loadCatalogTranslations(supabaseAdmin, STORE_ID, 'product', null, ['productTitle', 'name']),
  ]);
  const aliases = new Map();
  for (const row of rows) {
    add(aliases, row.id, row.id);
    add(aliases, slugify(row.name), row.id);
    for (const title of Object.values(translations[row.id] || {})) add(aliases, slugify(title), row.id);
  }
  return aliases;
});
