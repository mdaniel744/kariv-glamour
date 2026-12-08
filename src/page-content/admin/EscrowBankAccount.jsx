'use client';

import React, { useEffect, useState } from 'react';
import { listPlatformPaymentDestinations, updatePlatformPaymentDestination } from '@/actions/dealerPurchasePolicies';
import { COMPANY_DETAILS } from '@/lib/companyDetails';

export default function EscrowBankAccount() {
  const [account, setAccount] = useState(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let mounted = true;
    listPlatformPaymentDestinations().then(rows => {
      if (!mounted) return;
      const escrow = rows.find(row => row.purchaseRoute === 'escrow');
      if (!escrow) throw new Error('Missing escrow configuration');
      setAccount({ ...escrow, beneficiaryName: escrow.beneficiaryName || COMPANY_DETAILS.legalName });
    }).catch(() => { if (mounted) setMessage('Das Treuhandkonto konnte nicht geladen werden.'); });
    return () => { mounted = false; };
  }, [revision]);

  async function save(event) {
    event.preventDefault();
    if (!account || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await updatePlatformPaymentDestination(account);
      if (result.ok) setAccount(result.destination);
      setMessage(result.ok ? 'Treuhandkonto gespeichert.' : result.error);
    } catch {
      setMessage('Das Treuhandkonto konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <section aria-labelledby="escrow-bank-heading" className="space-y-3 rounded-lg border border-border p-5">
      <h2 id="escrow-bank-heading" className="text-lg font-medium">Treuhandkonto für neue Bestellungen</h2>
      <p className="text-sm text-muted-foreground">Käufer überweisen an Kariv Glamour s.r.o. Bestätigen Sie das Empfängerkonto anhand der Bankunterlagen des Unternehmens.</p>
      {account && <form onSubmit={save}>
        <fieldset disabled={saving} className="space-y-3">
          {[['beneficiaryName', 'Kontoinhaber'], ['bankName', 'Bank'], ['iban', 'IBAN'], ['bic', 'BIC / SWIFT (optional)']].map(([key, label]) => (
            <label key={key} className="block text-sm">{label}
              <input className="mt-1 block w-full rounded border border-border bg-background px-3 py-2" autoComplete="off" value={account[key]}
                onChange={event => { setAccount({ ...account, [key]: event.target.value, verified: false }); setMessage(''); }} />
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={account.verified}
              onChange={event => setAccount({ ...account, verified: event.target.checked })} />
            Kariv als Kontoinhaber und die Bankverbindung geprüft
          </label>
          <button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" type="submit">
            {saving ? 'Wird gespeichert …' : 'Treuhandkonto speichern'}
          </button>
        </fieldset>
      </form>}
      <p role="status" className="text-sm">{message}</p>
      <button type="button" disabled={saving} className="text-sm text-primary underline"
        onClick={() => { setAccount(null); setMessage(''); setRevision(value => value + 1); }}>Kontodaten neu laden</button>
    </section>
  );
}
