import React, { useState } from 'react';
import { cancelInvoiceOrder } from '@/actions/orders';
import DealerInvoicePanel from '@/components/orders/DealerInvoicePanel';
import { formatPrice } from '@/lib/constants';

export default function InvoiceOrderPending({ order, onCancel, busy, onUpdated }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const cancelled = order.escrowStatus === 'cancelled';
  async function cancel() {
    if (!window.confirm('Diese verbindliche Bestellung stornieren und die Uhr wieder freigeben?')) return;
    if (onCancel) return onCancel();
    setSaving(true);
    try {
      const result = await cancelInvoiceOrder(order.id);
      if (result.ok) onUpdated(result.order);
      else setError(result.error);
    } catch {
      setError('Bitte aktualisieren Sie die Bestellübersicht und prüfen Sie den Status.');
    } finally {
      setSaving(false);
    }
  }
  return <section className="space-y-4 break-words rounded-lg border border-current/20 p-5 text-sm leading-relaxed">
    <h2 className="font-display text-xl">{cancelled ? 'Bestellung storniert' : 'Bestellung eingegangen'}</h2>
    <p className="break-all font-mono text-xs">{order.orderReference}</p>
    <p>{order.products[0]?.productTitle}<br />Verkäufer · {order.dealerName}</p>
    <p className="font-medium">{formatPrice(order.totalAmount, order.currency, 'de')} inkl. 19 % MwSt. und versichertem Versand</p>
    {!cancelled && <>
      <p>Die Uhr ist verbindlich bestellt und reserviert. Die Rechnung steht noch aus. Bitte überweisen Sie erst nach Freigabe der Rechnung und vor dem Versand.</p>
      <p>Voraussichtliche Lieferung innerhalb Deutschlands in 2 bis 6 Werktagen nach Zahlungseingang.</p>
      {onUpdated && <>
        <p>{order.customerName} · {order.customerEmail}</p>
        <p>Rechnungsanschrift · {[order.billingDetails?.street, order.billingDetails?.postalCode, order.billingDetails?.city, order.billingDetails?.country].filter(Boolean).join(', ')}</p>
        <DealerInvoicePanel order={order} onUpdated={onUpdated} />
      </>}
      <button type="button" className="underline underline-offset-4" disabled={busy || saving} onClick={cancel}>Bestellung stornieren</button>
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}
