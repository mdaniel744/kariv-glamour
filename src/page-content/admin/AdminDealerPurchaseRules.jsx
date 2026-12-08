'use client';

import React, { useEffect, useState } from 'react';
import { getDealerPurchasePolicy, listDealerPurchasePolicies, updateDealerPurchasePolicy } from '@/actions/dealerPurchasePolicies';
import EscrowBankAccount from './EscrowBankAccount';

const inputClass = 'block w-full rounded border border-border bg-background px-3 py-2 text-sm text-foreground';

export default function AdminDealerPurchaseRules() {
  const [dealers, setDealers] = useState(null);
  const [dealerId, setDealerId] = useState('');
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    listDealerPurchasePolicies().then((rows) => {
      if (!active) return;
      setDealers(rows);
      setDealerId((id) => rows.some((row) => row.dealerUserId === id) ? id : rows[0]?.dealerUserId || '');
    }).catch(() => { if (active) setMessage('Die Händlerliste konnte nicht geladen werden.'); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    let active = true;
    setDraft(null);
    if (dealerId) {
      getDealerPurchasePolicy(dealerId).then((policy) => {
        if (active) setDraft(policy);
      }).catch(() => { if (active) setMessage('Die Zahlungsdaten konnten nicht geladen werden.'); });
    }
    return () => { active = false; };
  }, [dealerId, refresh]);

  const dealer = dealers?.find((row) => row.dealerUserId === dealerId);
  const edit = (fields) => {
    setMessage('');
    setDraft((previous) => ({ ...previous, ...fields }));
  };
  const save = async (event) => {
    event.preventDefault();
    if (!draft || draft.dealerUserId !== dealerId || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await updateDealerPurchasePolicy(draft);
      if (result.ok) {
        setDraft(result.policy);
        setMessage('Zahlungseinstellungen gespeichert.');
      } else {
        setMessage(result.error);
      }
    } catch {
      setMessage('Die Zahlungseinstellungen konnten nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };
  const ready = dealer?.hasApprovedApplication && draft?.sellerVerified && draft?.paymentDetailsVerified &&
    draft.complianceStatus === 'clear' && draft.refundStatus === 'clear';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-2xl text-foreground">Zahlungseinstellungen</h1>
      <EscrowBankAccount />
      <h2 className="text-lg font-medium">Direktzahlungen für frühere Bestellungen</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Prüfen Sie die Identität des Händlers und bestätigen Sie die Bankverbindung über einen bereits bekannten Kontakt, bevor Sie Direktzahlungen freigeben.
        Bei einem offenen Streitfall bleibt die Zahlung bis zur Klärung gesperrt.
      </p>
      <label className="block space-y-2 text-sm">Händler
        <select className={inputClass} value={dealerId} disabled={saving || !dealers?.length}
          onChange={(event) => { setDraft(null); setMessage(''); setDealerId(event.target.value); }}>
          {!dealers?.length && <option value="">{dealers ? 'Keine Händler verfügbar' : 'Wird geladen …'}</option>}
          {dealers?.map((row) => <option key={row.dealerUserId} value={row.dealerUserId}>{row.companyName}</option>)}
        </select>
      </label>
      {draft?.dealerUserId === dealerId && dealer && (
        <form onSubmit={save} className="space-y-5 rounded-lg border border-border p-5">
          <fieldset disabled={saving} className="space-y-4">
            <legend className="mb-3 font-medium">Empfängerkonto</legend>
            {[['paymentBeneficiaryName', 'Kontoinhaber'], ['paymentBankName', 'Bank'], ['paymentIban', 'IBAN'], ['paymentBic', 'BIC / SWIFT (optional)']].map(([key, label]) => (
              <label key={key} className="block space-y-1 text-sm">{label}
                <input className={inputClass} value={draft[key]} autoComplete="off"
                  onChange={(event) => edit({ [key]: event.target.value, paymentDetailsVerified: false, directSalesEnabled: false })} />
              </label>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.sellerVerified}
                onChange={(event) => edit({ sellerVerified: event.target.checked, directSalesEnabled: false })} />
              Identität des Händlers geprüft
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.paymentDetailsVerified}
                onChange={(event) => edit({ paymentDetailsVerified: event.target.checked, directSalesEnabled: false })} />
              Kontoinhaber und Bankverbindung unabhängig bestätigt
            </label>
            <label className="block space-y-1 text-sm">Compliance-Prüfung
              <select className={inputClass} value={draft.complianceStatus}
                onChange={(event) => edit({ complianceStatus: event.target.value, directSalesEnabled: false })}>
                <option value="clear">Freigegeben</option><option value="review">In Prüfung</option><option value="suspended">Gesperrt</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm">Rückerstattungen
              <select className={inputClass} value={draft.refundStatus}
                onChange={(event) => edit({ refundStatus: event.target.value, directSalesEnabled: false })}>
                <option value="clear">Keine Sperre</option><option value="overdue">Überfällige Erstattung</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.directSalesEnabled} disabled={!ready && !draft.directSalesEnabled}
                onChange={(event) => edit({ directSalesEnabled: event.target.checked })} />
              Direktzahlungen an diesen Händler freigeben
            </label>
            {!dealer.hasApprovedApplication && <p className="text-sm text-muted-foreground">Die Händlerzulassung ist derzeit nicht aktiv.</p>}
            <button type="submit" disabled={saving} className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {saving ? 'Wird gespeichert …' : 'Zahlungseinstellungen speichern'}
            </button>
          </fieldset>
        </form>
      )}
      <p role="status" className="text-sm text-foreground">{message}</p>
      <button type="button" disabled={saving} onClick={() => { setMessage(''); setDraft(null); setRefresh((n) => n + 1); }}
        className="text-sm text-primary underline">Gespeicherte Daten neu laden</button>
    </div>
  );
}
