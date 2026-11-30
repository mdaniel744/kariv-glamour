import { BRAND_COLLECTION_GROUPS, getBrandCollection } from '../brandCollectionRegistry.js';
import { normalizeCollectionKey } from '../collectionOrdering.js';
import { collectionSelection } from '../collectionProductSelection.js';

// A guide can discuss a specific reference within a broader family. Use the
// destination's own name so its link describes what shoppers will actually see.
const familiesByTopic = {
  speedSeamaster: ['speedmaster', 'seamaster'],
  pilot: ['pilots-watches'],
  ingenieur: ['ingenieur'],
  duoface: ['reverso'],
  carreraFormula: ['carrera', 'formula-1'],
  connected: ['connected-calibre-e5'],
  blackBay: ['black-bay'],
  blackBayPelagos: ['black-bay', 'pelagos'],
  luminorRadiomir: ['luminor', 'radiomir'],
  luminorSubmersible: ['luminor', 'submersible'],
  serpenti: ['serpenti'],
  octo: ['octo-finissimo'],
  laureato: ['laureato'],
};

export function guideCollectionLinks(route, topic) {
  if (!route.pageData.isGuide) return [];
  if (route.pageKey === 'grandSeiko' && topic === 'snowflakeShunbun') {
    return [
      { path: '/grand-seiko-snowflake', label: 'Grand Seiko Snowflake' },
      { path: '/grand-seiko-shunbun', label: 'Grand Seiko Shunbun' },
    ];
  }
  return (familiesByTopic[topic] || []).flatMap((slug) => {
    const destination = getBrandCollection(route.pageKey, slug);
    return destination ? [{
      path: `/${destination.pathPrefix}/${slug}`,
      label: `${destination.brandName} ${destination.collection.name}`,
    }] : [];
  });
}

// A filtered landing can hand off to its full inventory only when its stored
// assignments identify one family. An arbitrary union of siblings stays broad.
export function landingCollectionLink(route) {
  const { pageData } = route;
  const group = BRAND_COLLECTION_GROUPS[route.pageKey];
  const raw = pageData.filter?.collection ?? pageData.collectionFilter?.collection;
  if (pageData.isGuide || !group || !raw) return null;
  const keys = new Set([].concat(raw).map(normalizeCollectionKey));
  const family = group.collections.find((collection) => {
    const own = [collection.name, collection.slug, ...(collection.catalogNames || [])].map(normalizeCollectionKey);
    if ([...keys].every((key) => own.includes(key))) return true;
    const selection = collectionSelection(collection, group.collections);
    if (selection.clientFilter && !pageData.clientFilter) return false;
    const expected = new Set([].concat(selection.filter.collection).map(normalizeCollectionKey));
    return keys.size === expected.size && [...keys].every((key) => expected.has(key));
  });
  if (!family) return null;
  const label = normalizeCollectionKey(family.name).includes(normalizeCollectionKey(group.brandName))
    ? family.name : `${group.brandName} ${family.name}`;
  return { path: `/${group.pathPrefix}/${family.slug}`, label };
}
