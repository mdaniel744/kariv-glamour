/**
 * Same slug convention used by AdminProducts/AdminBrands/AdminCollections/AdminGuides:
 * lowercase, non-alphanumeric runs collapsed to a single hyphen.
 */
export function slugify(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

/**
 * The German storefront and feed share a saved slug or an immutable ID.
 * A title change cannot move a listing whose slug has never been supplied.
 */
export function productSlug(product) {
  return [product?.slug_de, product?.slug, product?.id].find(isRouteSegment) || '';
}

export function isRouteSegment(value) {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
    && value !== '.' && value !== '..' && !/[%/?#\\]/.test(value)
    && [...value].every((character) => character.charCodeAt(0) >= 32);
}
