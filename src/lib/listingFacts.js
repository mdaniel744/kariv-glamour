export const UNAVAILABLE_REASONS = ['Sold', 'Reserved', 'Coming Soon'];

// Older dashboard records use Yes/No strings. An absent or unrecognized
// answer carries no information about which accessories come with the watch.
export function accessoryIncluded(value) {
  if (typeof value === 'boolean') return value;
  const answer = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (['yes', 'true'].includes(answer)) return true;
  if (['no', 'false'].includes(answer)) return false;
  return null;
}
