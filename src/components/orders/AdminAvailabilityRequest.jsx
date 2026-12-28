import React, { useState } from 'react';
import { cancelAvailabilityRequest, confirmOrderAvailability } from '@/actions/orders';
import { formatPrice } from '@/lib/constants';
import DealerInvoicePanel from '@/components/orders/DealerInvoicePanel';

function Address({ title, address }) {
  return (
    <div>
      <h2 className="mb-2 text-xs text-[#C5A367]">{title}</h2>
      {address ? <address className="not-italic">
        <p>{address.fullName}</p>
        <p>{address.street}</p>
        <p>{address.postalCode} {address.city} · {address.country}</p>
        {address.phone && <p>{address.phone}</p>}
      </address> : <p>Adresse fehlt</p>}
    </div>
  );
}

export default function AdminAvailabilityRequest({ order, onUpdated }) {
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancelled = order.escrowStatus === 'cancelled' || order.purchaseStatus === 'cancelled';
  const active = !cancelled && order.escrowStatus === 'pending_review' && !order.paymentProofUrl && !order.invoiceIssued;

  async function update(cancel) {
    if (busy || !active) return;
    if (cancel && !window.confirm('Diese unbezahlte Anfrage endgültig stornieren?')) return;
    setBusy(true);
    setError('');
    try {
      const result = cancel
        ? await cancelAvailabilityRequest(order.id)
        : await confirmOrderAvailability(order.id, reference.trim());
      if (result.ok && result.order) onUpdated(result.order);
      else setError(result.error || 'Bitte laden Sie den aktuellen Status neu.');
    } catch {
      setError('Aktualisierung fehlgeschlagen. Bitte laden Sie den aktuellen Status neu.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 break-words text-sm leading-relaxed text-[#E5E5E5]">
      <header>
        <h1 className="font-display text-xl">{cancelled ? 'Stornierte Bestellanfrage' : 'Bestellanfrage'}</h1>
        <p className="break-all font-mono text-xs text-[#C5A367]">{order.orderReference}</p>
        <p>{order.customerName} · {order.customerEmail}</p>
      </header>
      <section className="space-y-2 border border-white/10 bg-[#111] p-5">
        <h2 className="text-xs text-[#C5A367]">Verkäufer und Artikel</h2>
        <p>{order.dealerName} <span className="text-xs text-neutral-400">{order.dealerId}</span></p>
        {order.products?.map((item, index) => (
          <div key={item.productId || index}>
            <p>{item.quantity || 1} × {item.productTitle_de || item.productTitle} · {formatPrice(item.price, item.currency || order.currency)}</p>
            <p className="font-mono text-xs text-neutral-400">{item.productId}</p>
          </div>
        ))}
        <p className="border-t border-white/10 pt-2">Gesamtbetrag inkl. Versand · {formatPrice(order.totalAmount, order.currency || 'EUR')}</p>
      </section>
      <section className="grid gap-5 border border-white/10 bg-[#111] p-5 sm:grid-cols-2">
        <Address title="Rechnungsadresse" address={order.billingDetails} />
        <Address title="Lieferadresse" address={order.shippingDetails} />
      </section>
      {active && <section className="space-y-4 border border-[#C5A367]/40 bg-[#111] p-5">
        {order.availabilityConfirmed ? <>
          <h2 className="font-medium text-[#C5A367]">Verfügbarkeit bestätigt</h2>
          <p>Händlerreferenz · {order.confirmationReference}</p>
          <p>Kariv darf erst nach Prüfung des Zahlungskontos und der Vollmacht des Händlers in dessen Namen abrechnen.</p>
          <DealerInvoicePanel order={order} onUpdated={onUpdated} />
        </> : <form className="space-y-3" onSubmit={event => { event.preventDefault(); update(false); }}>
          <h2 className="font-medium text-[#C5A367]">Verfügbarkeit prüfen</h2>
          <p>Bitte lassen Sie sich die Verfügbarkeit zum angefragten Preis vom Händler bestätigen. Die Bestätigung erstellt keine Rechnung und fordert keine Zahlung an.</p>
          <label className="block">Referenz der Händlerbestätigung (keine Bankdaten)
            <input className="mt-1 block w-full border border-white/20 bg-black p-2" value={reference}
              onChange={event => setReference(event.target.value)} required minLength={3} maxLength={100} disabled={busy} />
          </label>
          <button type="submit" disabled={busy || reference.trim().length < 3}
            className="rounded bg-[#C5A367] px-4 py-2 text-black disabled:opacity-50">Verfügbarkeit bestätigen</button>
        </form>}
        <button type="button" disabled={busy} onClick={() => update(true)}
          className="rounded border border-red-400/40 px-4 py-2 text-red-300 disabled:opacity-50">Anfrage stornieren</button>
        {error && <p role="alert" className="text-red-300">{error}</p>}
      </section>}
    </div>
  );
}
