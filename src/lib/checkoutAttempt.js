// Keep a timed-out submission retryable even after a refresh in the same tab.
// A guest's capability is sent only in the action body and in their private
// receipt fragment. It never appears in a product URL or tracking payload.
export function getCheckoutAttempt(productId, userId, previous = null) {
  const storageKey = 'kariv_checkout_' + productId + '_' + (userId || 'guest');
  if (previous?.storageKey === storageKey) return previous;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (/^[a-f0-9]{64}$/.test(saved?.idempotencyKey) && (userId || /^[a-f0-9]{64}$/.test(saved?.guestAccessKey))) {
      return { storageKey, idempotencyKey: saved.idempotencyKey, guestAccessKey: userId ? undefined : saved.guestAccessKey };
    }
  } catch { /* Private browsing can disable session storage. */ }
  const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  const attempt = { storageKey, idempotencyKey: randomKey(), guestAccessKey: userId ? undefined : randomKey() };
  try { sessionStorage.setItem(storageKey, JSON.stringify(attempt)); } catch { /* In-memory retries still work. */ }
  return attempt;
}

export function forgetCheckoutAttempt(attempt) {
  try { sessionStorage.removeItem(attempt.storageKey); } catch { /* Storage is optional. */ }
}
