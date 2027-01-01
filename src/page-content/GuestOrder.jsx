'use client';

import { useEffect, useState } from 'react';
import InvoiceOrderPending from '@/components/orders/InvoiceOrderPending';
import DealerInvoicePanel from '@/components/orders/DealerInvoicePanel';
import AvailabilityRequest from '@/components/orders/AvailabilityRequest';
import { cancelMyUnpaidOrder, confirmBuyerInspection, confirmPaymentSent, flagOrder, getGuestReceipt, restoreGuestOrderAccess } from '@/actions/orders';
import { uploadPaymentProof } from '@/actions/storage';
import { useCheckoutQuoteTime } from '@/hooks/useCheckoutQuoteTime';
import { currentPaymentDeadline } from '@/lib/checkoutTerms';

import { customerOrderCopy } from '@/lib/customerOrderCopy';
import { languagePath } from '@/lib/locales';
const control = 'rounded border px-4 py-2 disabled:opacity-50';

export default function GuestOrder({ id, locale = 'de' }) {
  const copy = customerOrderCopy[locale] || customerOrderCopy.de;
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [evidence, setEvidence] = useState(null);
  const [issue, setIssue] = useState('');

  useEffect(() => {
    let current = true;
    document.documentElement.lang = locale;
    document.title = copy.guest + ' | 24Kariv';
    const key = window.location.hash.slice(1);
    // A reload during the exchange can reuse the original link until the server
    // has committed the order-scoped HttpOnly cookie.
    async function open() {
      if (key) {
        if (!/^[0-9a-f]{64}$/.test(key) || !await restoreGuestOrderAccess(id, key)) return null;
      }
      const result = await getGuestReceipt(id);
      if (key && result && current) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      return result;
    }
    open().then(result => { if (current) setReceipt(result); }).catch(() => {
      if (current) setError(copy.error);
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [id, locale, copy]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (!result?.ok) {
        setError(copy.error);
      }
      setReceipt(await getGuestReceipt(id));
    } catch {
      setError(copy.error);
    } finally {
      setBusy(false);
    }
  }

  const o = receipt?.order;
  const clock = useCheckoutQuoteTime();
  const deadline = currentPaymentDeadline(o, clock ?? Date.now(), locale);
  const awaitingPayment = o?.escrowStatus === 'dealer_accepted' && o.purchaseStatus === 'awaiting_payment';
  const inspected = Boolean(o?.buyerInspectionAcceptedAt);
  const openIssue = ['open', 'under_review'].includes(receipt?.dispute?.status);
  const withinReview = !o?.deliveryConfirmedAt || Date.now() < Date.parse(o.deliveryConfirmedAt) + 14 * 86400000;
  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-10">
    <a href={languagePath('/', locale)} className="font-medium underline">24Kariv</a>
    <h1 className="font-display text-3xl">{o?.availabilityRequest && !o.invoiceIssued ? copy.request : copy.guest}</h1>
    {loading ? <p>{copy.loading}</p> : !o && <p>{copy.help}</p>}
    {error && <p role="alert">{error}</p>}
    {o?.invoiceOrder && !o.invoiceIssued ? (
      <InvoiceOrderPending locale={locale} copy={copy} order={o} busy={busy} onCancel={() => run(() => cancelMyUnpaidOrder(id))} />
    ) : o?.availabilityRequest && !o.invoiceIssued ? (
      <AvailabilityRequest locale={locale} copy={copy} order={o} busy={busy} onCancel={() => run(() => cancelMyUnpaidOrder(id))} />
    ) : o && <>
      <section aria-label={copy.details} className="space-y-2 border-y py-4">
        <strong className="break-all">{o.orderReference}</strong><p>{o.paymentProofUrl && awaitingPayment ? copy.received : copy[o.escrowStatus] || copy.processing}</p>
        {o.products.map((item, index) => <p key={item.productId || index}>{item.productTitle}</p>)}
        <p>{copy.seller}: {o.dealerName}</p>
        <p>{copy.total}: {new Intl.NumberFormat(locale, { style: 'currency', currency: o.currency }).format(o.totalAmount)}</p>
        <p>{copy.payee}</p>
        {o.trackingNumber && <p>{copy.tracking}: {o.trackingNumber}</p>}
      </section>
      {o.invoiceIssued && <DealerInvoicePanel order={o} buyerView />}
      {awaitingPayment && !o.paymentProofUrl && <section className="space-y-3">
        <h2 className="text-xl">{copy.payment}</h2>
        {o.invoiceIssued ? null : deadline ? <>
          <p>{copy.reserved} {deadline} {copy.deadline}</p>
          <p className="break-all">{copy.reference}: {o.orderReference}</p>
          <p className="whitespace-pre-line">{o.sellerPaymentInstructions}</p>
        </> : <p>{copy.hold}</p>}
        <label className="block">{copy.proof} <input type="file" accept="application/pdf,image/*" onChange={e => setEvidence(e.target.files?.[0])} /></label>
        <button className={control} disabled={busy || !evidence} onClick={() => run(async () => {
          const data = new FormData(); data.set('file', evidence);
          const upload = await uploadPaymentProof(id, data);
          return upload.ok ? confirmPaymentSent(id, upload.key) : upload;
        })}>{copy.upload}</button>
      </section>}
      {o.paymentProofUrl && <p>{copy.received}</p>}
      {o.justificationMessage && <p>{copy.question}: {o.justificationMessage}</p>}
      {receipt.dispute && <p>{copy.issue}: {openIssue ? copy.open : copy.closed}</p>}
      {inspected && <p>{copy.accepted}</p>}
      {o.hasBuyerInspection && !inspected && !openIssue && withinReview && ['shipped','verified'].includes(o.escrowStatus) &&
        <section className="space-y-3"><h2 className="text-xl">{copy.inspect}</h2>
          <label className="block"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> {copy.consent}</label>
          <button className={control} disabled={busy || !confirmed} onClick={() => run(() => confirmBuyerInspection(id))}>{copy.release}</button>
        </section>}
      {o.hasBuyerInspection && !inspected && !openIssue && withinReview && ['funds_secured','shipped','verified'].includes(o.escrowStatus) &&
        <section className="space-y-3"><h2 className="text-xl">{copy.report}</h2>
          <label className="block">{copy.describe} <textarea className="block w-full rounded border p-2" maxLength={4000} value={issue} onChange={e => setIssue(e.target.value)} /></label>
          <button className={control} disabled={busy || issue.trim().length < 10} onClick={() => run(() => flagOrder(id, 'other', issue))}>{copy.submit}</button>
        </section>}
    </>}
    <a className="block underline" href={languagePath('/customer-service', locale)}>{copy.contact}</a>
  </main>;
}
