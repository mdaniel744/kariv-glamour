'use client';

import React, { useEffect, useState } from 'react';
import { getInvoiceReadiness, issueDealerInvoice } from '@/actions/dealerInvoices';
import { useCheckoutQuoteTime } from '@/hooks/useCheckoutQuoteTime';
import { currentPaymentDeadline, getCheckoutQuote, GERMAN_VAT_RATE } from '@/lib/checkoutTerms';
import { formatPrice } from '@/lib/constants';

const fields = [
  ['number', 'Rechnungsnummer des Händlers'],
  ['address', 'Vollständige Geschäftsanschrift des Händlers'],
  ['tax_id', 'Steuernummer oder USt-IdNr. des Händlers'],
  ['delivery', 'Lieferdatum oder vereinbarter Lieferzeitraum'],
  ['mandate', 'Interne Referenz der Vollmacht (keine Bankdaten)'],
];
const numberPattern = /^[a-zA-Z0-9/._-]{3,60}$/;

function Totals({ order }) {
  const { netAmount, vatAmount } = getCheckoutQuote({ amount: Number(order.totalAmount), currency: order.currency, country: 'DE' });
  return (
    <dl className="space-y-1 border-y border-current/20 py-3">
      <div className="flex justify-between gap-2"><dt>Nettobetrag</dt><dd>{formatPrice(netAmount)}</dd></div>
      <div className="flex justify-between gap-2"><dt>Umsatzsteuer ({GERMAN_VAT_RATE} %)</dt><dd>{formatPrice(vatAmount)}</dd></div>
      <div className="flex justify-between gap-2"><dt>Versand</dt><dd>{formatPrice(0)}</dd></div>
      <div className="flex justify-between gap-2 font-medium"><dt>Gesamtbetrag</dt><dd>{formatPrice(order.totalAmount)}</dd></div>
    </dl>
  );
}

function IssuedInvoice({ order }) {
  const now = useCheckoutQuoteTime();
  const invoice = order.invoiceDetails;
  const buyer = order.billingDetails;
  if (!invoice || !buyer) return <p role="alert">Rechnung konnte nicht geladen werden. Bitte kontaktieren Sie Kariv.</p>;
  const deadline = order.escrowStatus === 'dealer_accepted' && !order.paymentProofUrl &&
    order.paymentStatus !== 'Awaiting Confirmation' && currentPaymentDeadline(order, now ?? Date.now());
  const issued = new Date(invoice.issued_at).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' });
  return (
    <article id="kariv-invoice" className="mb-6 space-y-4 break-words border border-border bg-white p-5 text-sm leading-relaxed text-neutral-900">
      <style>{`@media print {
        body *:not(:has(#kariv-invoice), #kariv-invoice, #kariv-invoice *) { display: none !important; }
        body *:has(#kariv-invoice) { display:block !important; height:auto !important; overflow:visible !important; padding:0 !important; margin:0 !important; }
        #kariv-invoice button { display:none !important; }
      }`}</style>
      <header>
        <h2 className="text-xl font-medium">Vorausrechnung {invoice.number}</h2>
        <p>Rechnungsdatum · {issued}</p>
        <p>Bestellnummer · {order.orderReference}</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <section>
          <h3 className="font-medium">Verkäufer</h3>
          <p>{invoice.seller}</p>
          <p className="whitespace-pre-line">{invoice.address}</p>
          <p>Steuernummer / USt-IdNr. · {invoice.tax_id}</p>
        </section>
        <section>
          <h3 className="font-medium">Rechnungsempfänger</h3>
          <p>{buyer.fullName}</p><p>{buyer.street}</p>
          <p>{buyer.postalCode} {buyer.city} · {buyer.country}</p>
        </section>
      </div>
      <p>Lieferung · {invoice.delivery}</p>
      {order.products.map((item, index) => (
        <div key={item.productId || index} className="flex justify-between gap-2">
          <p>{item.quantity || 1} × {item.productTitle_de || item.productTitle}</p>
          <p>{formatPrice(item.price)}</p>
        </div>
      ))}
      <Totals order={order} />
      <p>Kariv Glamour s.r.o. stellt diese Rechnung im Namen und für Rechnung des genannten Händlers aus und nimmt die Zahlung für ihn entgegen.</p>
      {deadline ? <section>
        <p>{order.invoiceOrder ? 'Bitte überweisen Sie den Rechnungsbetrag innerhalb der angegebenen Frist vor dem Versand.' : 'Die Vorausrechnung begründet keine Zahlungspflicht. Sie können das Angebot durch fristgerechte Überweisung annehmen.'}</p>
        <h3 className="font-medium">Banküberweisung bis {deadline} Uhr (Berliner Zeit)</h3>
        <p className="whitespace-pre-line">{order.sellerPaymentInstructions}</p>
        <p>Verwendungszweck · {order.orderReference}</p>
        <p>Nach Fristablauf bitte nicht mehr überweisen.</p>
      </section> : <p>{order.escrowStatus === 'cancelled' ? 'Bestellung storniert.' : order.paymentStatus === 'Paid' ? 'Betrag bezahlt.' : 'Bitte überweisen Sie derzeit keinen Betrag. Bei Fragen wenden Sie sich an Kariv.'}</p>}
      <button type="button" className="text-sm underline" onClick={() => window.print()}>Rechnung drucken oder als PDF speichern</button>
    </article>
  );
}

function InvoiceForm({ order, onUpdated }) {
  const [ready, setReady] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let current = true;
    getInvoiceReadiness(order.id)
      .then(result => { if (current) setReady(result); })
      .catch(() => { if (current) setReady({ ok: false, error: 'Freigabe konnte nicht geprüft werden. Bitte laden Sie die Seite neu.' }); });
    return () => { current = false; };
  }, [order.id]);

  const eligible = ready?.ok === true && order.currency === 'EUR' && order.billingDetails && order.shippingDetails?.country === 'DE';
  async function issue(event) {
    event.preventDefault();
    if (!eligible || !authorized || busy) return;
    const data = new FormData(event.currentTarget);
    const details = Object.fromEntries(fields.map(([key]) => [key, String(data.get(key) || '').trim()]));
    if (!numberPattern.test(details.number) || Object.values(details).some(value => value.length < 3 || value.length > 200)) {
      return setError('Bitte prüfen Sie die Angaben. Die Rechnungsnummer darf nur Buchstaben, Ziffern, Punkt, Schrägstrich, Bindestrich und Unterstrich enthalten.');
    }
    if (!window.confirm(`Rechnung ${details.number} über ${formatPrice(order.totalAmount)} im Namen von ${order.dealerName} verbindlich ausstellen und die Zahlung freigeben?`)) return;
    setBusy(true);
    setError('');
    try {
      const result = await issueDealerInvoice(order.id, { ...details, authorized: true });
      if (!result?.ok || !result.order) return setError(result?.error || 'Bitte prüfen Sie den aktuellen Rechnungsstatus.');
      if (result.emailed === false) window.alert('Die Rechnung wurde ausgestellt. Die E-Mail konnte nicht versandt werden. Bitte prüfen Sie die Zustellung und stellen Sie keine zweite Rechnung aus.');
      onUpdated(result.order);
    } catch {
      setReady({ ok: false, error: 'Status unklar. Bitte laden Sie die Bestellung neu und prüfen Sie, ob die Rechnung bereits ausgestellt wurde.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={issue} className="space-y-4 border-y border-white/10 py-4">
      <h3 className="text-lg">Rechnungsentwurf · {order.dealerName}</h3>
      {order.currency === 'EUR' && <Totals order={order} />}
      {!eligible && <p role="status" className="text-amber-200">{!ready ? 'Freigabe wird geprüft …' : 'Rechnungsstellung gesperrt. ' +
        (ready.error || 'Ein geprüftes Zahlungskonto, eine Rechnungsadresse und eine Lieferung nach Deutschland in EUR sind erforderlich.')}</p>}
      <fieldset disabled={!eligible || busy} className="space-y-3 disabled:opacity-60">
        {fields.map(([name, label]) => (
          <label key={name} className="block">{label}
            <input name={name} required minLength={3} maxLength={name === 'number' ? 60 : 200} autoComplete="off"
              className="mt-1 block w-full border border-white/20 bg-black p-2" />
          </label>
        ))}
        <label className="block">
          <input type="checkbox" required checked={authorized} onChange={event => setAuthorized(event.target.checked)} /> Ich bestätige die Vollmacht des Händlers für Kariv zur Rechnungsstellung und zum Zahlungseinzug für diese Bestellung. Ich habe die Angaben geprüft. Es gilt der Regelsteuersatz von 19 %.
        </label>
        <button type="submit" disabled={!eligible || busy || !authorized} className="rounded bg-[#C5A367] px-4 py-2 text-black disabled:opacity-50">
          {busy ? 'Wird ausgestellt …' : 'Rechnung ausstellen und Zahlung freigeben'}
        </button>
      </fieldset>
      {error && <p role="alert" className="text-red-300">{error}</p>}
    </form>
  );
}

export default function DealerInvoicePanel({ order, buyerView = false, onUpdated }) {
  if (order.invoiceIssued) return <IssuedInvoice order={order} />;
  if (buyerView || (!(order.invoiceOrder && order.inventoryReserved) && !(order.availabilityRequest && order.availabilityConfirmed)) ||
      order.escrowStatus !== 'pending_review' || order.paymentProofUrl || !onUpdated) return null;
  return <InvoiceForm key={order.id} order={order} onUpdated={onUpdated} />;
}
