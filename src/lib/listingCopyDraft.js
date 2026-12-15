import { CASE_MATERIALS, DIAL_COLORS } from './constants.js';
import { productListingFacts, productLocalizedText, productMetaDescription, productMetaTitle } from './productMerchant.js';

const movements = {
  Automatic: 'an automatic movement',
  'Self-winding': 'a self-winding movement',
  'Manual-winding': 'a manually wound movement',
  Quartz: 'a quartz movement',
  'Spring Drive': 'a Spring Drive movement',
};

// Suggestions for a new listing's English author. Keep the live fallback separate
// so saving an unrelated edit never writes over an existing editorial review.
export function suggestListingCopy(product, style = 'notes') {
  if (!productLocalizedText(product, 'productTitle', 'en')) return {};
  const suggestions = {};
  const facts = productListingFacts(product, 'en');
  const material = CASE_MATERIALS.includes(product.caseMaterial) ? product.caseMaterial.toLowerCase() : '';
  const dial = DIAL_COLORS.includes(product.dialColor) ? product.dialColor.toLowerCase() : '';
  const movement = Object.hasOwn(movements, product.movementType) ? movements[product.movementType] : '';
  // A dealer's own text is the starting point. Never auto-fill a whole
  // description from the same three attributes on every submission.
  const observation = String(product.draftObservation || '').trim();
  const details = [];
  if (style === 'design') {
    if (dial && material) details.push(`The ${dial} dial sits in a ${material} case.`);
    else if (dial) details.push(`The dial is ${dial}.`);
    else if (material) details.push(`The case is ${material}.`);
    if (movement && !details.length) details.push(`The watch uses ${movement}.`);
  }
  if (style === 'technical') {
    if (movement) details.push(`The watch uses ${movement}.`);
    if (material && dial) details.push(`The ${material} case frames a ${dial} dial.`);
  }
  const body = style === 'design' ? [details.join(' '), observation] : [observation, details.join(' ')];
  if (body.some(Boolean) && !productLocalizedText(product, 'productDescription', 'en')) {
    suggestions.productDescription = body.filter(Boolean).join('\n\n');
  }
  if (facts && !productLocalizedText(product, 'shortDescription', 'en')) suggestions.shortDescription = facts;
  const text = productMetaDescription({ ...product, productDescription: product.productDescription || suggestions.productDescription }, 'en', 165);
  if (!text && !facts) return {};
  if (!productLocalizedText(product, 'metaTitle', 'en')) suggestions.metaTitle = productMetaTitle(product, 'en');
  if (text && !productLocalizedText(product, 'metaDescription', 'en')) suggestions.metaDescription = text;
  return suggestions;
}
