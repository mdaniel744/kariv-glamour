import { BRAND_DATA } from './constants.js';
import { getEditorialGuide } from './editorialGuides.js';
import { getSeoLandingRoute, getSeoLandingRouteForBrandPath, SEO_LANDING_ROUTES } from './brandSeoRegistry.js';
import { BRAND_COLLECTION_GROUPS, getBrandCollection } from './brandCollectionRegistry.js';
import { canonicalSeoSlug } from './watchResearch/articles.js';
import { legacyCollectionDestination } from './legacyCollectionSearch.js';
import { GUIDE_ALIASES, staticStorefrontAliases } from './storefrontAliases.js';
import { indexableGuideLocales } from './guideIndexing.js';
import { indexableBrandLocales, indexableLegalLocales } from './contentIndexing.js';
import { isRouteSegment, productSlug } from './slug.js';

const aliases = staticStorefrontAliases();
const staticPages = new Set(['about', 'authentication', 'buyer-protection', 'customer-service', 'guides',
  'sell-trade', 'brands', 'shop', 'login', 'register', 'forgot-password', 'reset-password', 'sso-callback',
  'admin', 'cart', 'wishlist', 'portal']);
const portalPages = new Set(['become-dealer', 'inquiries', 'listings', 'mails', 'orders', 'profile',
  'sales-inquiries', 'sales-messages', 'sales', 'wishlist']);
const brandGroups = new Map(Object.values(BRAND_COLLECTION_GROUPS).map(group => [group.pathPrefix, group]));

export async function resolveGuideDestination(slug, legacy, getPublishedGuide) {
  if (legacy && Object.hasOwn(GUIDE_ALIASES, slug)) return '/guides/' + GUIDE_ALIASES[slug];
  if (getEditorialGuide(slug)) return '/guides/' + encodeURIComponent(slug);
  const guide = await getPublishedGuide(slug);
  if (!indexableGuideLocales(guide).includes('de')) return null;
  const canonical = guide.slug || guide.id;
  return isRouteSegment(canonical) ? '/guides/' + encodeURIComponent(canonical) : null;
}

export async function resolveLegacyDestination(path, data) {
  if (path === '/') return '/';
  let parts;
  try {
    parts = path.slice(1).split('/').map(decodeURIComponent);
  } catch {
    return null;
  }
  if (parts.some(part => !isRouteSegment(part))) return null;
  const [section, slug] = parts;
  const normalized = '/' + parts.map(encodeURIComponent).join('/');
  if (parts.length === 1) {
    return aliases.get(section) || ((staticPages.has(section) || getSeoLandingRoute(section)) ? normalized : null);
  }
  if (section === 'admin') return normalized;
  if (section === 'portal' && ((parts.length === 2 && portalPages.has(slug))
    || (parts.length === 3 && ['listings', 'orders'].includes(slug)))) return normalized;
  if (parts.length !== 2) return null;
  if (section === 'checkout') return normalized;
  if (section === 'collections') return legacyCollectionDestination(slug);
  if (section === 'guides' || section === 'watch-guides') {
    return resolveGuideDestination(slug, section === 'watch-guides', data.getPublishedGuide);
  }
  if (section === 'product') {
    // This read is scoped to independently approved dealers and eligible German listings.
    const product = await data.getProductBySlug(slug);
    const canonical = product?.isPublished === true && productSlug(product);
    return canonical ? '/product/' + encodeURIComponent(canonical) : null;
  }
  if (section === 'legal') {
    return indexableLegalLocales(await data.getLegalPageBySlug(slug)).includes('de') ? normalized : null;
  }
  if (section === 'dealer-profile') {
    const { profile } = await data.getDealerPageData(slug);
    return profile?.verifiedStatus === 'verified' ? normalized : null;
  }
  if (section === 'brands') {
    if (BRAND_DATA.some(brand => brand.slug === slug)) return normalized;
    const { brand, products } = await data.getBrandPageData(slug, undefined, 'de');
    if (brand && products == null) throw new Error('Brand inventory is unavailable');
    return brand && indexableBrandLocales(brand, Boolean(products?.length)).includes('de') ? normalized : null;
  }
  const group = brandGroups.get(section);
  if (!group) return null;
  if (getBrandCollection(group.pageKey, slug)) return normalized;
  const alias = getSeoLandingRouteForBrandPath(group.pageKey, slug);
  return alias ? '/' + canonicalSeoSlug(alias, SEO_LANDING_ROUTES) : null;
}

// Preserve filters and tracking (including repeated keys), while fixed alias
// filters take precedence. Never accept a destination outside this origin.
export function migrationLocation(destination, originalSearch, canonicalOrigin) {
  const target = new URL(destination, 'https://24kariv.com');
  if (target.origin !== 'https://24kariv.com') throw new Error('Invalid migration destination');
  const fixedKeys = new Set(target.searchParams.keys());
  for (const [key, value] of originalSearch) {
    if (!fixedKeys.has(key)) target.searchParams.append(key, value);
  }
  return (canonicalOrigin === 'https://24kariv.com' ? canonicalOrigin : '') + target.pathname + target.search + target.hash;
}
