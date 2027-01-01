import { SUPPORTED_LOCALES } from './locales.js';
import { germanPublicationDecision } from './germanPublication.js';

export const publicGermanListingDecision = germanPublicationDecision;

export function isProductIndexable(product, locale = 'de') {
  // Every language uses the same reviewed inventory, with translated listing
  // facts available even when an optional seller narrative is missing.
  return SUPPORTED_LOCALES.includes(locale) && !germanPublicationDecision(product).reason;
}
