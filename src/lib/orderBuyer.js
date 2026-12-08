import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { cookies, headers } from 'next/headers';
import { getCurrentUser } from './serverAuth.js';

export const isOrderId = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
export function guestBuyerId(secret) {
  return typeof secret === 'string' && /^[0-9a-f]{64}$/.test(secret)
    ? 'guest_' + createHash('sha256').update('kariv-order-access-v1:' + secret).digest('hex')
    : null;
}

function cookieName(id) {
  return (process.env.NODE_ENV === 'production' ? '__Host-' : '') + 'kariv-order-' + id.toLowerCase();
}

export async function setGuestAccess(orderId, secret) {
  if (!isOrderId(orderId) || !guestBuyerId(secret)) throw new Error('Invalid guest order access.');
  const jar = await cookies();
  jar.set(cookieName(orderId), secret, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: '/', maxAge: 60 * 60 * 24 * 90,
  });
}

export async function getGuestOrderBuyer(orderId) {
  if (!isOrderId(orderId)) return null;
  const stored = (await cookies()).get(cookieName(orderId))?.value;
  const guest = guestBuyerId(stored);
  return guest ? { id: guest } : null;
}

export async function getOrderBuyer(orderId) {
  return await getGuestOrderBuyer(orderId) || await getCurrentUser();
}

export async function guestNetworkKey() {
  const h = await headers();
  const ip = h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return key && isIP(ip || '') ? createHmac('sha256', key).update('kariv-checkout-network:' + ip).digest('hex') : null;
}
