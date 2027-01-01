import React from 'react';
import { formatPrice } from '@/lib/constants';

export default function AvailabilityRequest({ order, busy, onCancel, locale = 'de', copy = {} }) {
  const cancelled = order.escrowStatus === 'cancelled' || order.purchaseStatus === 'cancelled';
  const canCancel = order.escrowStatus === 'pending_review' && !cancelled && !order.paymentProofUrl;
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5 text-sm leading-relaxed text-foreground">
      <div>
        <p className="break-all font-mono text-xs text-muted-foreground">{order.orderReference}</p>
        <h2 className="mt-2 text-lg font-medium">
          {cancelled ? (copy.withdrawn || 'Anfrage storniert') : order.availabilityConfirmed ? (copy.available || 'Verfügbarkeit bestätigt') : (copy.requested || 'Anfrage eingegangen')}
        </h2>
      </div>
      {order.products?.map((item, index) => (
        <p key={item.productId || index} className="font-medium">{item['productTitle_' + locale] || item.productTitle || item.productTitle_de}</p>
      ))}
      <dl>
        <div><dt className="inline text-muted-foreground">{copy.seller || 'Verkäufer'} </dt><dd className="inline">{order.dealerName}</dd></div>
        <div><dt className="inline text-muted-foreground">{copy.estimate || 'Angefragter Gesamtpreis'} </dt><dd className="inline">{formatPrice(order.totalAmount, order.currency || 'EUR', locale)}</dd></div>
      </dl>
      {cancelled ? <p>{copy.ended || 'Die Anfrage ist beendet. Es ist keine Zahlung fällig.'}</p> : <>
        <p>{order.availabilityConfirmed
          ? (copy.confirmed || 'Der Händler hat die Verfügbarkeit bestätigt. Eine Rechnung liegt noch nicht vor.')
          : (copy.checking || 'Kariv klärt mit dem Händler, ob die Uhr verfügbar ist.')}</p>
        <p>{copy.nonbinding || 'Die Anfrage ist unverbindlich. Bitte überweisen Sie jetzt kein Geld. Eine Rechnung stellt Kariv im Namen des Händlers aus. Der Händler bleibt Ihr Verkäufer.'}</p>
        {canCancel && <button type="button" disabled={busy} className="rounded-lg border border-border px-4 py-2 disabled:opacity-50"
          onClick={() => { if (window.confirm((copy.confirmWithdrawal || 'Möchten Sie Ihre Anfrage zurückziehen?'))) onCancel(); }}>
          {busy ? (copy.busy || 'Wird bearbeitet …') : (copy.withdraw || 'Anfrage zurückziehen')}
        </button>}
      </>}
    </section>
  );
}
