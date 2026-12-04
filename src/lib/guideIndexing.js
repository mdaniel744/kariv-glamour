import { germanEditorialField } from './contentIndexing.js';
import { isRouteSegment } from './slug.js';

export function indexableGuideLocales(guide) {
  if (!isRouteSegment(guide?.slug || guide?.id)) return [];
  return germanEditorialField(guide, 'title') && germanEditorialField(guide, 'content') ? ['de'] : [];
}
