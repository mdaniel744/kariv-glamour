import nodemailer from 'nodemailer';
import { DEFAULT_CONTACT_FROM } from './contactEmail.js';

import { COMPANY_DETAILS } from './companyDetails.js';

const origin = 'https://24kariv.com';
const signature = '\n\nIhr 24Kariv-Team';

export async function sendGuestOrderEmail(email, path, reference, request = false, invoiceOrder = null) {
  const subject = request ? 'Ihre unverbindliche Bestellanfrage' : 'Ihre Bestellung bei 24Kariv';
  const message = invoiceOrder
    ? 'Ihre verbindliche Bestellung bei ' + invoiceOrder.dealerName + ' ist eingegangen. Die Uhr ist für Sie reserviert.\n\n' +
      invoiceOrder.products[0].productTitle + '\nGesamtbetrag inkl. MwSt. und Versand ' +
      new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(invoiceOrder.totalAmount) +
      '\n\nBitte überweisen Sie erst nach Erhalt der freigegebenen Rechnung und vor dem Versand. Die Zahlungsdaten finden Sie dann in Ihrer Bestellübersicht. Die Lieferung erfolgt voraussichtlich 2 bis 6 Werktage nach Zahlungseingang.'
    : request
    ? 'Ihre Anfrage ist eingegangen. Kariv prüft die Verfügbarkeit beim Händler. Sie haben noch keinen Kaufvertrag geschlossen. Bitte überweisen Sie kein Geld. Der Händler bleibt Verkäufer. Eine eventuelle Vorausrechnung von Kariv im Namen des Händlers finden Sie in Ihrer Bestellübersicht.'
    : 'Die aktuellen Zahlungsinformationen finden Sie in Ihrer Bestellübersicht.';
  const privacy = path.includes('#') ? '\n\nBewahren Sie diesen persönlichen Link sicher auf. Wer ihn besitzt, kann Ihre Bestellung einsehen und verwalten.' : '';
  return send(email, subject + ' · ' + reference, message + '\n\n' + reference + '\n' + origin + path + privacy + signature);
}

export async function sendRequestAlert(id, binding = false) {
  if (binding) return send(COMPANY_DETAILS.email, 'Neue Bestellung · 24Kariv',
    'Die Uhr ist reserviert. Bitte prüfen Sie die Vollmacht und stellen Sie die Rechnung im Namen des Händlers aus. Noch kein Zahlungseingang.\n' + origin + '/admin/orders/' + id);
  return send(COMPANY_DETAILS.email, 'Neue Bestellanfrage · 24Kariv',
    'Bitte prüfen Sie Preis und Verfügbarkeit beim Händler. Die Anfrage ist unbezahlt.\n' + origin + '/admin/orders/' + id);
}

export async function sendInvoiceNotice(order) {
  const link = order.buyerId?.startsWith('guest_')
    ? 'Öffnen Sie dazu den persönlichen Link aus Ihrer Eingangsbestätigung.'
    : origin + '/portal/orders/' + order.id;
  return send(order.customerEmail, 'Vorausrechnung ' + order.invoiceNumber + ' · 24Kariv',
    (order.invoiceOrder
      ? 'Kariv hat im Namen von ' + order.dealerName + ' die Rechnung zu Ihrer Bestellung ' + order.orderReference + ' ausgestellt. Bitte überweisen Sie den Betrag innerhalb der angegebenen Frist vor dem Versand. '
      : 'Der Händler hat die Verfügbarkeit bestätigt. Kariv hat im Namen von ' + order.dealerName +
    ' eine Vorausrechnung zu Ihrer Anfrage ' + order.orderReference + ' ausgestellt.\n\n' +
    'Die Vorausrechnung begründet keine Zahlungspflicht. Sie können das Angebot durch fristgerechte Zahlung annehmen. ') +
    'Prüfen Sie Betrag, Bankverbindung und Frist ausschließlich in Ihrer privaten Bestellübersicht. ' +
    'Überweisen Sie nicht nach Ablauf der Frist oder wenn dort keine Bankverbindung mehr angezeigt wird.\n\n' + link + signature);
}

async function send(email, subject, text) {
  const { SMTP_HOST: host, SMTP_PORT: port, SMTP_USER: user, SMTP_PASSWORD: pass } = process.env;
  if (!host || !port || !user || !pass) return false;
  const transport = nodemailer.createTransport({
    host, port: Number(port), secure: Number(port) === 465, auth: { user, pass },
    connectionTimeout: 8000, socketTimeout: 10000,
  });
  try {
    const result = await transport.sendMail({
      from: process.env.CONTACT_FROM_EMAIL || DEFAULT_CONTACT_FROM, to: email,
      subject, text,
      disableFileAccess: true, disableUrlAccess: true,
    });
    return Boolean(result?.accepted?.length);
  } finally {
    transport.close();
  }
}
