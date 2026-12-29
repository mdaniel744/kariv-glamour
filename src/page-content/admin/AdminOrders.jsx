import React, { useState, useEffect } from 'react';
import LocalizedLink from '@/components/LocalizedLink';
import { getAdminOrders, updateEscrowStatus, updateTrackingNumber, requestJustification, adminReplyToOrder } from '@/actions/orders';
import { formatPrice } from '@/lib/constants';
import { useToast } from '@/components/ui/use-toast';
import OrderStatusBadge from '@/components/orders/OrderStatusBadge';
import { ESCROW_TRANSITIONS } from '@/lib/escrowConstants';
import { getEscrowCopy } from '@/lib/escrowCopy';
import { getDirectOrderCopy, getPurchaseRouteLabel, isProtectedOrder } from '@/lib/orderPresentation';
import { useLanguage } from '@/lib/languageContext';
import { ChevronDown, Truck, FileCheck2, ExternalLink, Send } from 'lucide-react';

function availableTransitions(order) {
  let transitions = ESCROW_TRANSITIONS[order.escrowStatus] || [];
  if (order.purchaseRoute === 'dealer_direct') {
    const dealerOwnedTransitions = new Set(['dealer_accepted', 'funds_secured', 'shipped']);
    transitions = transitions.filter((status) => !dealerOwnedTransitions.has(status));
  }
  if (!String(order.trackingNumber || '').trim()) {
    transitions = transitions.filter((status) => status !== 'shipped');
  }
  if (order.escrowStatus !== 'verified') return transitions;
  const deliveredAt = Date.parse(order.deliveryConfirmedAt || '');
  const reviewEnded = Number.isFinite(deliveredAt) && Date.now() >= deliveredAt + 14 * 24 * 60 * 60 * 1000;
  return reviewEnded ? transitions : transitions.filter((status) => status !== 'funds_released');
}

export default function AdminOrders() {
  const { toast } = useToast();
  const { locale } = useLanguage();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pendingAvailability, setPendingAvailability] = useState(false);
  const [page, setPage] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [justSubject, setJustSubject] = useState('');
  const [justMessage, setJustMessage] = useState('');
  const [sendingJust, setSendingJust] = useState(false);
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(false);
    setExpanded(null);
    getAdminOrders({ limit: 51, offset: page * 50, pendingAvailability })
      .then(result => { if (current) setOrders(result); })
      .catch(() => { if (current) setLoadError(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [page, pendingAvailability]);

  const statusCopyFor = (order) => isProtectedOrder(order) ? getEscrowCopy(locale) : getDirectOrderCopy(locale);

  const updateEscrow = async (order, escrowStatus) => {
    const id = order.id;
    const res = await updateEscrowStatus(id, escrowStatus);
    if (res.ok) {
      setOrders(prev => prev.map(o => o.id === id ? res.order : o));
      const prefix = isProtectedOrder(res.order) ? 'Protected payment' : 'Order';
      toast({ title: `${prefix} status updated to ${statusCopyFor(res.order).labels[escrowStatus]}` });
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  const sendJustification = async (id) => {
    if (!justSubject.trim() || !justMessage.trim()) {
      toast({ title: 'Error', description: 'Subject and message are required', variant: 'destructive' });
      return;
    }
    setSendingJust(true);
    try {
      const res = await requestJustification(id, justSubject.trim(), justMessage.trim());
      if (res.ok) {
        setOrders(prev => prev.map(o => o.id === id ? res.order : o));
        setJustSubject(''); setJustMessage('');
        toast({ title: 'Justification request sent to buyer' });
      } else {
        toast({ title: 'Error', description: res.error, variant: 'destructive' });
      }
    } finally {
      setSendingJust(false);
    }
  };

  const sendMessage = async (id) => {
    if (!msgBody.trim()) {
      toast({ title: 'Error', description: 'Message is required', variant: 'destructive' });
      return;
    }
    setSendingMsg(true);
    try {
      const res = await adminReplyToOrder(id, msgSubject.trim(), msgBody.trim());
      if (res.ok) {
        setMsgSubject(''); setMsgBody('');
        toast({ title: 'Message sent to buyer' });
      } else {
        toast({ title: 'Error', description: res.error, variant: 'destructive' });
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const updateTracking = async (id, trackingNumber) => {
    const res = await updateTrackingNumber(id, trackingNumber);
    if (res.ok) {
      setOrders(prev => prev.map(o => o.id === id ? res.order : o));
      toast({ title: 'Tracking number updated' });
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  return (
    <div>
      <h1 className="text-xl font-display text-[#E5E5E5] font-light mb-4">Bestellungen</h1>
      <div className="mb-5 flex flex-wrap items-center gap-4 text-xs text-[#E5E5E5]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={pendingAvailability} onChange={event => {
            setPage(0);
            setPendingAvailability(event.target.checked);
          }} />
          Nur offene Bestellanfragen
        </label>
        {page > 0 && <button type="button" disabled={loading} className="text-[#C5A367]" onClick={() => setPage(page - 1)}>Zurück</button>}
        {orders.length > 50 && !loadError && <button type="button" disabled={loading} className="text-[#C5A367]" onClick={() => setPage(page + 1)}>Weitere Bestellungen</button>}
      </div>
      {loadError ? <p role="alert" className="text-sm text-red-300">Bestellungen konnten nicht geladen werden. Bitte laden Sie die Seite neu.</p> : loading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-20 bg-[#111] animate-pulse" />)}</div>
      ) : orders.length === 0 ? (
        <div className="text-center py-16 border border-white/5"><p className="text-[#8E8E93] text-sm">{pendingAvailability ? 'Keine offenen Bestellanfragen.' : 'Keine Bestellungen.'}</p></div>
      ) : (
        <div className="space-y-3">
          {orders.slice(0, 50).map(o => (
            <div key={o.id} className="bg-[#111] border border-white/5">
              <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <LocalizedLink to={`/admin/orders/${o.id}`} className="flex items-center gap-3 group">
                    {o.products?.[0]?.featuredImage && <img src={o.products[0].featuredImage} alt="" className="w-12 h-12 object-cover" />}
                    <div>
                      <p className="text-xs text-[#E5E5E5] font-medium group-hover:text-[#C5A367] transition-colors flex items-center gap-1">
                        {o.customerName}
                        <ExternalLink size={9} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                      </p>
                      <p className="text-[10px] text-[#8E8E93]">{o.customerEmail}</p>
                      <p className="text-[10px] text-[#8E8E93] font-mono">{o.orderReference || o.escrowReference}</p>
                      <p className="mt-1 text-[9px] uppercase tracking-[0.1em] text-[#C5A367]">{o.availabilityRequest ? 'Bestellanfrage' : getPurchaseRouteLabel(o, locale)}</p>
                    </div>
                  </LocalizedLink>
                  <div className="text-right">
                    <p className="text-sm text-[#C5A367] font-medium mb-1">{formatPrice(o.totalAmount, o.currency || 'EUR')}</p>
                    <OrderStatusBadge order={o} status={o.escrowStatus} locale={locale} />
                  </div>
                </div>
                {o.invoiceOrder && !o.invoiceIssued ? (
                  <LocalizedLink className="block text-xs text-[#C5A367] hover:underline" to={'/admin/orders/' + o.id}>
                    {o.products?.[0]?.productTitle} · {o.dealerName} · Bestellung öffnen
                  </LocalizedLink>
                ) : o.availabilityRequest ? (
                  <LocalizedLink className="block text-xs text-[#C5A367] hover:underline" to={`/admin/orders/${o.id}`}>
                    {o.products?.[0]?.productTitle_de || o.products?.[0]?.productTitle} · {o.dealerName} · Anfrage öffnen
                  </LocalizedLink>
                ) : <button onClick={() => setExpanded(expanded === o.id ? null : o.id)} className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-[#8E8E93] hover:text-[#E5E5E5]">
                  Manage <ChevronDown size={10} className={`transition-transform ${expanded === o.id ? 'rotate-180' : ''}`} />
                </button>}
              </div>

              {!o.availabilityRequest && expanded === o.id && (
                <div className="border-t border-white/5 p-4 space-y-3">
                  {/* Status controls */}
                  <div>
                    <p className="text-[10px] tracking-[0.1em] uppercase text-[#8E8E93] mb-1.5">{isProtectedOrder(o) ? 'Protected Payment Status' : 'Order Status'}</p>
                    <select value={o.escrowStatus} onChange={e => updateEscrow(o, e.target.value)} className="w-full bg-[#0A0A0B] border border-white/10 text-[10px] text-[#E5E5E5] px-2 py-1.5 outline-none focus:border-[#C5A367]">
                      {[o.escrowStatus, ...availableTransitions(o)].map(key => <option key={key} value={key}>{statusCopyFor(o).labels[key]}</option>)}
                    </select>
                  </div>

                  {/* Tracking number */}
                  <div>
                    <p className="text-[10px] tracking-[0.1em] uppercase text-[#8E8E93] mb-1.5 flex items-center gap-1"><Truck size={10} /> Tracking Number</p>
                    <div className="flex gap-2">
                      <input defaultValue={o.trackingNumber || ''} placeholder="Enter tracking number..." onBlur={e => e.target.value && e.target.value !== o.trackingNumber && updateTracking(o.id, e.target.value)} className="flex-1 bg-[#0A0A0B] border border-white/10 text-[10px] text-[#E5E5E5] px-2 py-1.5 outline-none focus:border-[#C5A367]" />
                    </div>
                  </div>

                  {/* Shipping address */}
                  {o.shippingDetails && (
                    <div className="text-[10px] text-[#8E8E93]">
                      <p className="tracking-[0.1em] uppercase mb-1">Ship To</p>
                      <p className="text-[#E5E5E5]">{o.shippingDetails.fullName}</p>
                      <p>{o.shippingDetails.street}, {o.shippingDetails.postalCode} {o.shippingDetails.city}, {o.shippingDetails.country}</p>
                    </div>
                  )}

                  {/* Payment method + status */}
                  {o.paymentMethod && (
                    <div className="text-[10px] text-[#8E8E93]">
                      Payment: <span className="text-[#E5E5E5] capitalize">{o.paymentMethod.replace('_', ' ')}</span>
                      {o.paymentStatus === 'Awaiting Confirmation' && (
                        <span className="ml-2 text-amber-400 font-medium">⚠ Buyer sent payment — verify funds</span>
                      )}
                    </div>
                  )}

                  {/* Payment proof */}
                  {o.paymentProofUrl && (
                    <div className="text-[10px] text-[#8E8E93]">
                      <p className="tracking-[0.1em] uppercase mb-1 flex items-center gap-1"><FileCheck2 size={10} /> Proof of Payment</p>
                      {o.paymentProofUrl.match(/\.(jpg|jpeg|png|webp|gif)$/i) ? (
                        <a href={o.paymentProofUrl} target="_blank" rel="noopener noreferrer" className="inline-block">
                          <img src={o.paymentProofUrl} alt="Payment proof" className="w-24 h-24 object-cover border border-white/10 hover:border-[#C5A367] transition-colors" />
                        </a>
                      ) : (
                        <a href={o.paymentProofUrl} target="_blank" rel="noopener noreferrer" className="text-[#C5A367] hover:underline flex items-center gap-1">
                          <ExternalLink size={10} /> View proof document
                        </a>
                      )}
                    </div>
                  )}

                  {/* Message buyer — always available */}
                  <div className="border-t border-white/5 pt-3">
                    <p className="text-[10px] tracking-[0.1em] uppercase text-[#C5A367] mb-1.5 flex items-center gap-1"><Send size={10} /> Message Buyer</p>
                    <input
                      value={msgSubject}
                      onChange={e => setMsgSubject(e.target.value)}
                      placeholder="Subject (optional)..."
                      className="w-full bg-[#0A0A0B] border border-white/10 text-[10px] text-[#E5E5E5] px-2 py-1.5 mb-2 outline-none focus:border-[#C5A367]"
                    />
                    <textarea
                      value={msgBody}
                      onChange={e => setMsgBody(e.target.value)}
                      placeholder="Type a message to the buyer... (appears in their Mails tab)"
                      rows={3}
                      className="w-full bg-[#0A0A0B] border border-white/10 text-[10px] text-[#E5E5E5] px-2 py-1.5 mb-2 outline-none focus:border-[#C5A367] resize-none"
                    />
                    <button
                      onClick={() => sendMessage(o.id)}
                      disabled={sendingMsg || !msgBody.trim()}
                      className="w-full bg-[#C5A367]/10 border border-[#C5A367]/30 text-[#C5A367] text-[10px] tracking-[0.1em] uppercase py-2 hover:bg-[#C5A367]/20 disabled:opacity-50"
                    >
                      {sendingMsg ? 'Sending...' : 'Send Message to Buyer'}
                    </button>
                  </div>

                  {/* Justification already requested */}
                  {o.paymentStatus === 'Justification Requested' && (
                    <div className="text-[10px] text-amber-400 font-medium">
                      ⚠ Justification requested — buyer notified in their Mails tab
                    </div>
                  )}

                  {/* Request justification form */}
                  {o.paymentStatus === 'Awaiting Confirmation' && (
                    <div className="border-t border-white/5 pt-3">
                      <p className="text-[10px] tracking-[0.1em] uppercase text-amber-400 mb-1.5">Request Further Justification</p>
                      <input
                        value={justSubject}
                        onChange={e => setJustSubject(e.target.value)}
                        placeholder="Email subject..."
                        className="w-full bg-[#0A0A0B] border border-white/10 text-[10px] text-[#E5E5E5] px-2 py-1.5 mb-2 outline-none focus:border-[#C5A367]"
                      />
                      <textarea
                        value={justMessage}
                        onChange={e => setJustMessage(e.target.value)}
                        placeholder="Message to buyer (e.g. proof is unreadable, please re-upload a clearer image)..."
                        rows={3}
                        className="w-full bg-[#0A0A0B] border border-white/10 text-[10px] text-[#E5E5E5] px-2 py-1.5 mb-2 outline-none focus:border-[#C5A367] resize-none"
                      />
                      <button
                        onClick={() => sendJustification(o.id)}
                        disabled={sendingJust}
                        className="w-full bg-amber-600/20 border border-amber-600/40 text-amber-400 text-[10px] tracking-[0.1em] uppercase py-2 hover:bg-amber-600/30 disabled:opacity-50"
                      >
                        {sendingJust ? 'Sending...' : 'Send to Buyer'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
