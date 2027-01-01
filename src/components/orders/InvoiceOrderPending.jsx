import React, { useState } from 'react';
import { cancelInvoiceOrder } from '@/actions/orders';
import DealerInvoicePanel from '@/components/orders/DealerInvoicePanel';
import { customerOrderCopy } from '@/lib/customerOrderCopy';
import { formatPrice } from '@/lib/constants';

export default function InvoiceOrderPending({ order, onCancel, busy, onUpdated, locale = 'de', copy = customerOrderCopy[locale] }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const cancelled = order.escrowStatus === 'cancelled';
  async function cancel() {
    if (!window.confirm(copy.confirmCancel)) return;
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
    <h2 className="font-display text-xl">{cancelled ? copy.cancelled : copy.pending_review}</h2>
    <p className="break-all font-mono text-xs">{order.orderReference}</p>
    <p>{order.products[0]?.productTitle}<br />{copy.seller} · {order.dealerName}</p>
    <p className="font-medium">{formatPrice(order.totalAmount, order.currency, locale)} {copy.included}</p>
    {!cancelled && <>
      <p>{copy.pending}</p>
      <p>{copy.delivery}</p>
      {onUpdated && <>
        <p>{order.customerName} · {order.customerEmail}</p>
        <p>Rechnungsanschrift · {[order.billingDetails?.street, order.billingDetails?.postalCode, order.billingDetails?.city, order.billingDetails?.country].filter(Boolean).join(', ')}</p>
        <DealerInvoicePanel order={order} onUpdated={onUpdated} />
      </>}
      <button type="button" className="underline underline-offset-4" disabled={busy || saving} onClick={cancel}>{copy.cancel}</button>
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}
