'use client';

import { useEffect, useState } from 'react';
import InvoiceOrderPending from '@/components/orders/InvoiceOrderPending';
import DealerInvoicePanel from '@/components/orders/DealerInvoicePanel';
import AvailabilityRequest from '@/components/orders/AvailabilityRequest';
import { cancelMyUnpaidOrder, confirmBuyerInspection, confirmPaymentSent, flagOrder, getGuestReceipt, restoreGuestOrderAccess } from '@/actions/orders';
import { uploadPaymentProof } from '@/actions/storage';
import { useCheckoutQuoteTime } from '@/hooks/useCheckoutQuoteTime';
import { currentPaymentDeadline } from '@/lib/checkoutTerms';

const states = {
  pending_review: 'Bestellung eingegangen',
  dealer_accepted: 'Bestellung eingegangen – Überweisung ausstehend', funds_secured: 'Zahlung bei Kariv eingegangen',
  shipped: 'Uhr versandt', verified: 'Uhr zugestellt', funds_released: 'Bestellung abgeschlossen',
  cancelled: 'Bestellung storniert', refunded: 'Zahlung erstattet',
};
const control = 'rounded border px-4 py-2 disabled:opacity-50';

export default function GuestOrder({ id }) {
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [evidence, setEvidence] = useState(null);
  const [issue, setIssue] = useState('');

  useEffect(() => {
    let current = true;
    const key = window.location.hash.slice(1);
    // A reload during the exchange can reuse the original link until the server
    // has committed the order-scoped HttpOnly cookie.
    async function open() {
      if (key) {
        if (!/^[0-9a-f]{64}$/.test(key) || !await restoreGuestOrderAccess(id, key)) return null;
      }
      const result = await getGuestReceipt(id);
      if (key && result && current) window.history.replaceState(window.history.state, '', window.location.pathname);
      return result;
    }
    open().then(result => { if (current) setReceipt(result); }).catch(() => {
      if (current) setError('Die Bestellung konnte nicht geladen werden. Bitte versuchen Sie es erneut.');
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [id]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (!result?.ok) {
        setError('Diese Aktion konnte nicht abgeschlossen werden. Bitte prüfen Sie den aktuellen Bestellstatus oder wenden Sie sich an den Kundenservice.');
      }
      setReceipt(await getGuestReceipt(id));
    } catch {
      setError('Die Bestellung konnte nicht aktualisiert werden. Bitte versuchen Sie es erneut.');
    } finally {
      setBusy(false);
    }
  }

  const o = receipt?.order;
  const clock = useCheckoutQuoteTime();
  const deadline = currentPaymentDeadline(o, clock ?? Date.now());
  const awaitingPayment = o?.escrowStatus === 'dealer_accepted' && o.purchaseStatus === 'awaiting_payment';
  const inspected = Boolean(o?.buyerInspectionAcceptedAt);
  const openIssue = ['open', 'under_review'].includes(receipt?.dispute?.status);
  const withinReview = !o?.deliveryConfirmedAt || Date.now() < Date.parse(o.deliveryConfirmedAt) + 14 * 86400000;
  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-10">
    <a href="/" className="font-medium underline">24Kariv</a>
    <h1 className="font-display text-3xl">{o?.availabilityRequest && !o.invoiceIssued ? 'Ihre Bestellanfrage' : 'Ihre Gastbestellung'}</h1>
    {loading ? <p>Bestellung wird geladen …</p> : !o && <p>Öffnen Sie den persönlichen Link aus Ihrer Bestellbestätigung und erlauben Sie für 24Kariv notwendige Cookies. Der Kundenservice hilft Ihnen mit Ihrer Bestellreferenz weiter.</p>}
    {error && <p role="alert">{error}</p>}
    {o?.invoiceOrder && !o.invoiceIssued ? (
      <InvoiceOrderPending order={o} busy={busy} onCancel={() => run(() => cancelMyUnpaidOrder(id))} />
    ) : o?.availabilityRequest && !o.invoiceIssued ? (
      <AvailabilityRequest order={o} busy={busy} onCancel={() => run(() => cancelMyUnpaidOrder(id))} />
    ) : o && <>
      <section aria-label="Bestelldetails" className="space-y-2 border-y py-4">
        <strong className="break-all">{o.orderReference}</strong><p>{o.paymentProofUrl && awaitingPayment ? 'Zahlungsbeleg zur Prüfung eingegangen' : states[o.escrowStatus] || 'Bestellung in Bearbeitung'}</p>
        {o.products.map((item, index) => <p key={item.productId || index}>{item.productTitle}</p>)}
        <p>Verkäufer: {o.dealerName}</p>
        <p>Gesamtbetrag: {new Intl.NumberFormat('de-DE', { style: 'currency', currency: o.currency }).format(o.totalAmount)}</p>
        <p>Zahlung an Kariv Glamour s.r.o. · Käuferschutz und versicherter Versand enthalten</p>
        {o.trackingNumber && <p>Sendungsnummer: {o.trackingNumber}</p>}
      </section>
      {o.invoiceIssued && <DealerInvoicePanel order={o} buyerView />}
      {awaitingPayment && !o.paymentProofUrl && <section className="space-y-3">
        <h2 className="text-xl">Zahlung per Banküberweisung</h2>
        {o.invoiceIssued ? null : deadline ? <>
          <p>Reserviert bis {deadline} Uhr (Berliner Zeit). Bitte überweisen Sie nach Fristablauf nicht mehr. Falls der Betrag bereits unterwegs ist, reichen Sie Ihren Zahlungsbeleg ein.</p>
          <p className="break-all">Verwendungszweck: {o.orderReference}</p>
          <p className="whitespace-pre-line">{o.sellerPaymentInstructions}</p>
        </> : <p>Bitte überweisen Sie vorerst keinen Betrag. Falls Sie bereits bezahlt haben, können Sie Ihren Beleg einreichen oder den Kundenservice kontaktieren.</p>}
        <label className="block">Zahlungsbeleg <input type="file" accept="application/pdf,image/*" onChange={e => setEvidence(e.target.files?.[0])} /></label>
        <button className={control} disabled={busy || !evidence} onClick={() => run(async () => {
          const data = new FormData(); data.set('file', evidence);
          const upload = await uploadPaymentProof(id, data);
          return upload.ok ? confirmPaymentSent(id, upload.key) : upload;
        })}>Zahlungsbeleg einreichen</button>
      </section>}
      {o.paymentProofUrl && <p>Zahlungsbeleg eingereicht.</p>}
      {o.justificationMessage && <p>Rückfrage von Kariv: {o.justificationMessage}</p>}
      {receipt.dispute && <p>Reklamation: {openIssue ? 'in Bearbeitung' : 'abgeschlossen'}</p>}
      {inspected && <p>Sie haben die Übereinstimmung der Uhr bestätigt.</p>}
      {o.hasBuyerInspection && !inspected && !openIssue && withinReview && ['shipped','verified'].includes(o.escrowStatus) &&
        <section className="space-y-3"><h2 className="text-xl">Uhr prüfen</h2>
          <label className="block"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Ich habe die Uhr erhalten, ihre Echtheit und Übereinstimmung mit der Beschreibung geprüft und stimme der Auszahlung an den Händler zu.</label>
          <button className={control} disabled={busy || !confirmed} onClick={() => run(() => confirmBuyerInspection(id))}>Prüfung bestätigen und Auszahlung freigeben</button>
        </section>}
      {o.hasBuyerInspection && !inspected && !openIssue && withinReview && ['funds_secured','shipped','verified'].includes(o.escrowStatus) &&
        <section className="space-y-3"><h2 className="text-xl">Problem mit der Bestellung melden</h2>
          <label className="block">Beschreiben Sie das Problem <textarea className="block w-full rounded border p-2" maxLength={4000} value={issue} onChange={e => setIssue(e.target.value)} /></label>
          <button className={control} disabled={busy || issue.trim().length < 10} onClick={() => run(() => flagOrder(id, 'other', issue))}>Reklamation einreichen</button>
        </section>}
    </>}
    <a className="block underline" href="/customer-service">Kundenservice kontaktieren</a>
  </main>;
}
