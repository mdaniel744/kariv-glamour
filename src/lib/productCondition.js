export function getProductCondition(product = {}) {
  const condition = String(product.condition || '').trim().toLowerCase();
  if (condition === 'new' || condition === 'neu') return 'https://schema.org/NewCondition';
  if (['refurbished', 'generalüberholt'].includes(condition)) return 'https://schema.org/RefurbishedCondition';
  if (['excellent', 'very good', 'good', 'used', 'pre-owned', 'gebraucht'].includes(condition)) return 'https://schema.org/UsedCondition';
  // Age and apparent wear on their own cannot establish new or used status.
  return undefined;
}
