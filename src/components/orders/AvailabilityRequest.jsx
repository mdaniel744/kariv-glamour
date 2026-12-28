import React from 'react';
import { formatPrice } from '@/lib/constants';

export default function AvailabilityRequest({ order, busy, onCancel }) {
  const cancelled = order.escrowStatus === 'cancelled' || order.purchaseStatus === 'cancelled';
  const canCancel = order.escrowStatus === 'pending_review' && !cancelled && !order.paymentProofUrl;
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 text-sm leading-relaxed text-foreground">
      <div>
        <p className="break-all font-mono text-xs text-muted-foreground">{order.orderReference}</p>
        <h2 className="mt-2 text-lg font-medium">
          {cancelled ? 'Anfrage storniert' : order.availabilityConfirmed ? 'Verfügbarkeit bestätigt' : 'Anfrage eingegangen'}
        </h2>
      </div>
      {order.products?.map((item, index) => (
        <p key={item.productId || index} className="font-medium">{item.productTitle_de || item.productTitle}</p>
      ))}
      <dl>
        <div><dt className="inline text-muted-foreground">Verkäufer </dt><dd className="inline">{order.dealerName}</dd></div>
        <div><dt className="inline text-muted-foreground">Angefragter Gesamtpreis </dt><dd className="inline">{formatPrice(order.totalAmount, order.currency || 'EUR')}</dd></div>
      </dl>
      {cancelled ? <p>Die Anfrage ist beendet. Es ist keine Zahlung fällig.</p> : <>
        <p>{order.availabilityConfirmed
          ? 'Der Händler hat die Verfügbarkeit bestätigt. Eine Rechnung liegt noch nicht vor.'
          : 'Kariv klärt mit dem Händler, ob die Uhr verfügbar ist.'}</p>
        <p>Die Anfrage ist unverbindlich. Bitte überweisen Sie jetzt kein Geld. Eine Rechnung stellt Kariv im Namen des Händlers aus. Der Händler bleibt Ihr Verkäufer.</p>
        {canCancel && <button type="button" disabled={busy} className="rounded-lg border border-border px-4 py-2 disabled:opacity-50"
          onClick={() => { if (window.confirm('Möchten Sie Ihre Anfrage zurückziehen?')) onCancel(); }}>
          {busy ? 'Wird bearbeitet …' : 'Anfrage zurückziehen'}
        </button>}
      </>}
    </section>
  );
}
