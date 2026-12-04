import { germanPublicationDecision } from './germanPublication.js';

export const publicGermanListingDecision = germanPublicationDecision;

export function isProductIndexable(product, locale = 'de') {
  return locale === 'de' && !germanPublicationDecision(product).reason;
}
