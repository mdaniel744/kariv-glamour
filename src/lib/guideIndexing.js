import { indexableLegalLocales } from './contentIndexing.js';
import { isRouteSegment } from './slug.js';

export function indexableGuideLocales(guide) {
  if (!isRouteSegment(guide?.slug || guide?.id)) return [];
  return indexableLegalLocales(guide);
}
