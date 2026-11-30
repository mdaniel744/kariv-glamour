// The saved English inventory response for this Daytona resolved these three
// fields and stripped their locale suffixes. Retain all other source fields
// and require the exact product revision before comparing that projection.
const daytonaId = '575c93e1-daf8-4351-aa77-c3a3cd1c7c49';
const daytonaRevision = '2026-10-04T15:50:50.904929+00:00';
const resolvedFields = ['productTitle', 'productDescription', 'shortDescription'];

export function observedEnglishProjection(product) {
  if (product.id !== daytonaId || product.updated_date !== daytonaRevision) return null;

  const projected = { ...product };
  for (const field of resolvedFields) {
    projected[field] = product[`${field}_en`] || product[field] || '';
    delete projected[`${field}_en`];
  }
  return projected;
}
