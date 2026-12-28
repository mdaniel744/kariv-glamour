'use client';

import React, { useRef, useState } from 'react';
import { COMPANY_DETAILS } from '@/lib/companyDetails';

const button = 'rounded bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-60';
const input = 'mt-1 block w-full rounded border border-border bg-background px-3 py-3 text-base text-foreground';

export default function WithdrawalForm() {
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [sending, setSending] = useState(false);
  const lock = useRef(false);
  const heading = useRef(null);
  function focusStep() {
    requestAnimationFrame(() => heading.current?.focus());
  }
  function review(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    if (!values.name.trim() || !values.contract.trim()) {
      setError('Bitte geben Sie Ihren Namen und den betroffenen Vertrag an.');
      return;
    }
    setDetails(values);
    focusStep();
  }
  async function submit() {
    if (!details || lock.current) return;
    lock.current = true;
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/withdrawal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, confirmed: true }),
      });
      if (response.status === 400) {
        setError('Bitte prüfen Sie Ihre Angaben. Verwenden Sie im Namens- und Vertragsfeld keine Links oder E-Mail-Adressen.');
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result?.ok || !result.receipt) throw new Error();
      setConfirmation(result);
      focusStep();
    } catch {
      setError('Der Eingang konnte nicht bestätigt werden. Bitte erklären Sie Ihren Widerruf rechtzeitig direkt beim Händler oder per E-Mail an ' + COMPANY_DETAILS.email + '.');
    } finally {
      setSending(false);
      lock.current = false;
    }
  }
  if (confirmation) return (
    <section className="space-y-4 rounded border border-border p-5" aria-live="polite">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">Ihr Widerruf ist eingegangen</h2>
      <p>{confirmation.emailed ? 'Die Bestätigung wurde zum Versand an Ihre E-Mail-Adresse übergeben.' : 'Der E-Mail-Versand der Bestätigung ist fehlgeschlagen. Speichern Sie bitte diesen Beleg. Ihr Widerruf ist bereits eingegangen.'}</p>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{confirmation.receipt}</p>
      <a href={'data:text/plain;charset=utf-8,' + encodeURIComponent(confirmation.receipt)}
        download={confirmation.id + '.txt'} className="inline-block font-semibold underline">Eingangsbestätigung speichern</a>
    </section>
  );
  return (
    <div className="rounded border border-border bg-card p-5 sm:p-7">
      <h2 ref={heading} tabIndex={-1} className="mb-4 text-lg font-semibold">{details ? '2. Erklärung prüfen' : '1. Angaben zum Widerruf'}</h2>
      <form hidden={Boolean(details)} onSubmit={review} method="post" action="/api/withdrawal">
        <label className="mb-4 block">Vor- und Nachname
          <input className={input} required name="name" autoComplete="name" maxLength={130} />
        </label>
        <label className="mb-4 block">Bestellnummer oder andere Angaben zum Vertrag
          <input className={input} required name="contract" maxLength={320} aria-describedby="scope-help" />
          <span id="scope-help" className="mt-2 block text-sm text-muted-foreground">Bei einem Teilwiderruf geben Sie bitte auch die betroffene Uhr an. Keine Bankdaten eingeben.</span>
        </label>
        <label className="mb-5 block">E-Mail-Adresse für die Eingangsbestätigung
          <input className={input} required name="email" type="email" autoComplete="email" maxLength={254} />
        </label>
        <input type="hidden" name="website" value="" />
        <button type="submit" className={button}>Angaben prüfen</button>
      </form>
      {details && (
        <div className="space-y-4">
          <p>Hiermit widerrufe ich den Kaufvertrag im nachfolgend angegebenen Umfang.</p>
          <dl className="space-y-2 break-words">
            <div><dt className="text-sm text-muted-foreground">Name</dt><dd>{details.name}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Vertrag oder Teil des Vertrags</dt><dd>{details.contract}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Bestätigung an</dt><dd>{details.email}</dd></div>
          </dl>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" disabled={sending} onClick={submit} className={button}>{sending ? 'Wird übermittelt …' : 'Widerruf bestätigen'}</button>
            <button type="button" disabled={sending} className="underline" onClick={() => { setDetails(null); setError(''); focusStep(); }}>Angaben ändern</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-4 font-medium text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
