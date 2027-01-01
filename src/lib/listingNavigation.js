import { BRAND_COLLECTION_GROUPS, listingBrandGroup, listingCollection } from './brandCollectionRegistry.js';
import { getSeoLandingRoute, SEO_LANDING_ROUTES } from './brandSeoRegistry.js';
import { normalizeCollectionKey } from './collectionOrdering.js';
import { canonicalSeoSlug } from './watchResearch/articles.js';
import { guideCollectionLinks } from './watchResearch/guideCollections.js';
import { guideTopic } from './watchResearch/topics.js';
import { isRouteSegment } from './sitemapXml.js';

const collectionLabel = {
  en: (name) => `Browse ${name} watches`,
  de: (name) => `${name} Uhren ansehen`,
  cs: (name) => `Prohlédnout hodinky ${name}`,
  fr: (name) => `Voir les montres ${name}`,
  es: (name) => `Ver los relojes ${name}`,
};

// Use the same editorial associations shown on the guides themselves. Where
// several guides mention a family, prefer the one covering the fewest families.
const guideByFamily = new Map();
for (const guide of SEO_LANDING_ROUTES.filter((route) => route.pageData.isGuide)) {
  const families = guideCollectionLinks(guide, guideTopic(guide.slug));
  if (!families.length || canonicalSeoSlug(guide, SEO_LANDING_ROUTES) !== guide.slug) continue;
  for (const { path } of families) {
    if (!guideByFamily.has(path) || families.length < guideByFamily.get(path).familyCount) {
      guideByFamily.set(path, { slug: guide.slug, familyCount: families.length });
    }
  }
}

// Only this compact result crosses the server/client boundary.
export function listingNavigation(product, locale) {
  const group = listingBrandGroup(product);
  // Other catalogue brands can use their own saved slug. A registered slug
  // belonging to a different maker must never label that maker as this brand.
  const registeredSlug = Object.values(BRAND_COLLECTION_GROUPS).some((entry) => entry.brandSlug === product.brandSlug);
  const brandSlug = group?.brandSlug || (!registeredSlug && isRouteSegment(product.brandSlug) ? product.brandSlug : undefined);
  const links = [];
  if (!group || !collectionLabel[locale]) return { brandSlug, links };
  const collection = listingCollection(product, group);
  const familyPath = collection && `/${group.pathPrefix}/${collection.slug}`;
  if (collection) {
    const hasBrand = `-${normalizeCollectionKey(collection.name)}-`.includes(`-${normalizeCollectionKey(group.brandName)}-`);
    const name = hasBrand ? collection.name : `${group.brandName} ${collection.name}`;
    links.push({ path: familyPath, label: collectionLabel[locale](name) });
  }
  const parent = collection?.parentCollection && group.collections.find((item) => item.name === collection.parentCollection);
  const guideSlug = collection?.guideSlug || guideByFamily.get(familyPath)?.slug
    || parent?.guideSlug || (parent && guideByFamily.get(`/${group.pathPrefix}/${parent.slug}`)?.slug)
    || `${group.brandSlug}-story`;
  const guide = getSeoLandingRoute(guideSlug);
  if (guide?.pageData.isGuide && guide.pageKey === group.pageKey) {
    const target = getSeoLandingRoute(canonicalSeoSlug(guide, SEO_LANDING_ROUTES));
    const label = target?.pageData[`h1_${locale}`]?.trim();
    if (target?.pageData.isGuide && target.pageKey === group.pageKey && label) links.push({ path: `/${target.slug}`, label });
  }
  return { brandSlug, links };
}
