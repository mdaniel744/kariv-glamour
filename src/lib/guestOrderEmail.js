import nodemailer from 'nodemailer';
import { DEFAULT_CONTACT_FROM } from './contactEmail.js';

// The secret stays in the URL fragment and is sent only in the private order email.
export async function sendGuestOrderEmail(email, path, reference) {
  const { SMTP_HOST: host, SMTP_PORT: port, SMTP_USER: user, SMTP_PASSWORD: pass } = process.env;
  if (!host || !port || !user || !pass) return false;
  const transport = nodemailer.createTransport({
    host, port: Number(port), secure: Number(port) === 465, auth: { user, pass },
    connectionTimeout: 8000, socketTimeout: 10000,
  });
  try {
    const result = await transport.sendMail({
      from: process.env.CONTACT_FROM_EMAIL || DEFAULT_CONTACT_FROM, to: email,
      subject: `Ihre Bestellung bei 24Kariv · ${reference}`,
      text: `Ihre Bestellreferenz: ${reference}\n\nÜber diesen privaten Link sehen Sie den Bestellstatus und die verifizierten Zahlungsdaten von Kariv Glamour s.r.o.:\nhttps://24kariv.com${path}\n\nBewahren Sie diesen persönlichen Link sicher auf. Wer ihn besitzt, kann Ihre Bestellung einsehen und verwalten.\n\nIhr 24Kariv-Team`,
      disableFileAccess: true, disableUrlAccess: true,
    });
    return Boolean(result?.accepted?.length);
  } finally {
    transport.close();
  }
}
