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
export function suggestListingCopy(product) {
  if (!productLocalizedText(product, 'productTitle', 'en')) return {};
  const suggestions = {};
  const facts = productListingFacts(product, 'en');
  const material = CASE_MATERIALS.includes(product.caseMaterial) ? product.caseMaterial.toLowerCase() : '';
  const dial = DIAL_COLORS.includes(product.dialColor) ? product.dialColor.toLowerCase() : '';
  const movement = Object.hasOwn(movements, product.movementType) ? movements[product.movementType] : '';
  const details = [];
  if (material && dial) details.push(`The ${material} case frames a ${dial} dial.`);
  else if (material === 'two-tone') details.push('The case has a two-tone finish.');
  else if (material) details.push(`The case is made of ${material}.`);
  else if (dial) details.push(`The watch has a ${dial} dial.`);
  if (movement) details.push(`${details.length ? 'It' : 'The watch'} uses ${movement}.`);
  if (details.length && !productLocalizedText(product, 'productDescription', 'en')) {
    suggestions.productDescription = details.join(' ');
  }
  if (facts && !productLocalizedText(product, 'shortDescription', 'en')) suggestions.shortDescription = facts;
  const text = productMetaDescription(product, 'en', 165) || suggestions.productDescription;
  if (!text && !facts) return {};
  if (!productLocalizedText(product, 'metaTitle', 'en')) suggestions.metaTitle = productMetaTitle(product, 'en');
  if (text && !productLocalizedText(product, 'metaDescription', 'en')) suggestions.metaDescription = text;
  return suggestions;
}
