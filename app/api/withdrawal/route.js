import { createHash, randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { COMPANY_DETAILS } from '../../../src/lib/companyDetails.js';
import { DEFAULT_CONTACT_FROM } from '../../../src/lib/contactEmail.js';

export const runtime = 'nodejs';

const recent = new Map();
const windowMs = 15 * 60 * 1000;
function limited(key, count) {
  const now = Date.now();
  const id = createHash('sha256').update(key).digest('hex');
  if (recent.size > 5000) {
    for (const [id, value] of recent) if (value.until <= now) recent.delete(id);
    if (recent.size > 5000 && !recent.has(id)) return true;
  }
  const entry = recent.get(id);
  if (!entry || entry.until <= now) {
    recent.set(id, { count: 1, until: now + windowMs });
    return false;
  }
  return ++entry.count > count;
}

function single(value, length) {
  if (typeof value !== 'string' || value.length > length || /[\p{Cc}\p{Cf}]/u.test(value)) return '';
  return value.trim();
}

async function readForm(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > 4096) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (body?.confirmed !== true || body?.website) return null;
  const name = single(body.name, 130);
  const email = single(body.email, 254);
  const contract = single(body.contract, 320);
  // One mailbox only. Do not relay links or user-defined message bodies.
  if (!name || !contract || !/^[a-z0-9_+.'%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)
      || /(?:https?:|www\.|@|[<>]|\b[\w-]+\.(?:com|net|org|de|io|ru|xyz|top|online|info)\b)/iu.test(name + ' ' + contract)) return null;
  return { name, email, contract };
}

const reply = (status, data = {}) => Response.json({ ok: status === 200, ...data },
  { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return reply(403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return reply(415);
  if (Number(request.headers.get('content-length')) > 4096) return reply(413);
  const form = await readForm(request).catch(() => null);
  if (!form) return reply(400);
  const { email, name, contract } = form;
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim();
  if ((ip && limited('ip:' + ip, 12)) || limited('email:' + email.toLowerCase(), 5)) return reply(429);
  const { SMTP_HOST: host, SMTP_PORT: port, SMTP_USER: user, SMTP_PASSWORD: pass } = process.env;
  if (!host || !port || !user || !pass) return reply(503);
  const id = 'WR-' + randomUUID().slice(0, 12).toUpperCase();
  const time = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'long', timeStyle: 'long', timeZone: 'Europe/Berlin',
  }).format(new Date());
  const receipt = [
    '24Kariv · Eingangsbestätigung zum Widerruf · ' + id,
    'Eingang am ' + time + ' (Berlin)',
    '',
    'Hiermit widerrufe ich den Kaufvertrag im nachfolgend angegebenen Umfang.',
    'Name · ' + name,
    'Vertrag oder Teil des Vertrags · ' + contract,
    'E-Mail für die Eingangsbestätigung · ' + email,
    '',
    'Kariv Glamour s.r.o. nimmt die Erklärung zur Weiterleitung an den verkaufenden Händler entgegen.',
    'Diese Bestätigung dokumentiert den Eingang. Sie ist keine Bestätigung einer Rückzahlung.',
    'Kontakt · ' + COMPANY_DETAILS.email,
  ].join('\n');
  const transport = nodemailer.createTransport({
    host, port: Number(port), secure: Number(port) === 465, requireTLS: true,
    auth: { user, pass }, connectionTimeout: 8000, socketTimeout: 10000,
  });
  const message = { from: process.env.CONTACT_FROM_EMAIL || DEFAULT_CONTACT_FROM,
    disableFileAccess: true, disableUrlAccess: true };
  try {
    // The support mailbox is the existing notified recipient. A public notice
    // never changes an order, moves funds, or discloses whether an order exists.
    const accepted = await transport.sendMail({
      ...message, to: COMPANY_DETAILS.email, replyTo: email, subject: 'Widerruf weiterleiten · ' + id,
      text: receipt + '\n\nServiceauftrag · Vertrag zuordnen, Händler umgehend informieren und Zahlungsstatus prüfen.',
    });
    if (!accepted?.accepted?.length) return reply(502);
    let emailed = false;
    try {
      const sent = await transport.sendMail({ ...message, to: email,
        subject: '24Kariv · Eingang Ihres Widerrufs · ' + id, text: receipt });
      emailed = Boolean(sent?.accepted?.length);
    } catch { /* Never ask the customer to submit an accepted notice twice. */ }
    return reply(200, { receipt, id, emailed });
  } catch {
    return reply(502);
  } finally {
    transport.close?.();
  }
}
