import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { staticStorefrontAliases, GUIDE_ALIASES } from '../src/lib/storefrontAliases.js';
import { LEGACY_COLLECTION_SEARCH, legacyCollectionDestination } from '../src/lib/legacyCollectionSearch.js';
import { BRAND_COLLECTION_GROUPS, getBrandCollection } from '../src/lib/brandCollectionRegistry.js';
import { SEO_LANDING_ROUTES } from '../src/lib/brandSeoRegistry.js';
import { EDITORIAL_GUIDES } from '../src/lib/editorialGuides.js';
import { canonicalSeoSlug } from '../src/lib/watchResearch/articles.js';

// Client menus and rich text only need paths. Keep research articles and brand
// catalogues out of the client by building their small URL index ahead of time.
export function storefrontLinkAliases() {
  const aliases = new Map(Array.from(staticStorefrontAliases(), ([slug, to]) => ['/' + slug, to]));
  for (const slug of Object.keys(LEGACY_COLLECTION_SEARCH)) aliases.set('/collections/' + slug, legacyCollectionDestination(slug));
  for (const guide of EDITORIAL_GUIDES) aliases.set('/watch-guides/' + guide.slug, '/guides/' + guide.slug);
  for (const [slug, to] of Object.entries(GUIDE_ALIASES)) aliases.set('/watch-guides/' + slug, '/guides/' + to);
  for (const route of SEO_LANDING_ROUTES) {
    const group = BRAND_COLLECTION_GROUPS[route.pageKey];
    const prefix = group.brandSlug + '-';
    if (!route.slug.startsWith(prefix)) continue;
    const suffix = route.slug.slice(prefix.length);
    if (!getBrandCollection(group.pageKey, suffix)) {
      aliases.set('/' + group.pathPrefix + '/' + suffix, '/' + canonicalSeoSlug(route, SEO_LANDING_ROUTES));
    }
  }
  return Object.fromEntries([...aliases].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  writeFileSync(new URL('../src/data/storefront-link-aliases.json', import.meta.url), JSON.stringify(storefrontLinkAliases(), null, 2) + '\n');
}
