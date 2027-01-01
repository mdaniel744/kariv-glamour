'use client';

import React, { useRef, useState } from 'react';
import { COMPANY_DETAILS } from '@/lib/companyDetails';

const button = 'rounded bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-60';
const input = 'mt-1 block w-full rounded border border-border bg-background px-3 py-3 text-base text-foreground';

export default function WithdrawalForm({ copy }) {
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
        setError(copy.invalid);
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result?.ok || !result.receipt) throw new Error();
      setConfirmation(result);
      focusStep();
    } catch {
      setError(copy.failed + COMPANY_DETAILS.email + '.');
    } finally {
      setSending(false);
      lock.current = false;
    }
  }
  if (confirmation) return (
    <section className="space-y-4 rounded border border-border p-5" aria-live="polite">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">{copy.received}</h2>
      <p>{confirmation.emailed ? copy.sent : copy.unsent}</p>
      <p lang="de" className="whitespace-pre-wrap break-words text-sm leading-relaxed">{confirmation.receipt}</p>
      <a href={'data:text/plain;charset=utf-8,' + encodeURIComponent(confirmation.receipt)}
        download={confirmation.id + '.txt'} className="inline-block font-semibold underline">{copy.save}</a>
    </section>
  );
  return (
    <div className="rounded border border-border bg-card p-5 sm:p-7">
      <h2 ref={heading} tabIndex={-1} className="mb-4 text-lg font-semibold">{details ? copy.stepTwo : copy.stepOne}</h2>
      <form hidden={Boolean(details)} onSubmit={review} method="post" action="/api/withdrawal">
        <label className="mb-4 block">{copy.fullName}
          <input className={input} required name="name" autoComplete="name" maxLength={130} />
        </label>
        <label className="mb-4 block">{copy.order}
          <input className={input} required name="contract" maxLength={320} aria-describedby="scope-help" />
          <span id="scope-help" className="mt-2 block text-sm text-muted-foreground">{copy.scope}</span>
        </label>
        <label className="mb-5 block">{copy.email}
          <input className={input} required name="email" type="email" autoComplete="email" maxLength={254} />
        </label>
        <input type="hidden" name="website" value="" />
        <button type="submit" className={button}>{copy.review}</button>
      </form>
      {details && (
        <div className="space-y-4">
          <p>{copy.declaration}</p>
          <dl className="space-y-2 break-words">
            <div><dt className="text-sm text-muted-foreground">{copy.name}</dt><dd>{details.name}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{copy.contract}</dt><dd>{details.contract}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{copy.recipient}</dt><dd>{details.email}</dd></div>
          </dl>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" disabled={sending} onClick={submit} className={button}>{sending ? copy.sending : copy.confirm}</button>
            <button type="button" disabled={sending} className="underline" onClick={() => { setDetails(null); setError(''); focusStep(); }}>{copy.edit}</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-4 font-medium text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
