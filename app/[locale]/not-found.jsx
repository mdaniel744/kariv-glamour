import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="mx-auto max-w-3xl px-6 py-20">
      <h1 className="mb-4 text-3xl font-semibold">Seite nicht gefunden</h1>
      <p className="mb-6">Diese Seite ist nicht verfügbar.</p>
      <Link className="text-primary underline" href="/shop">Aktuelle Uhrenangebote ansehen</Link>
    </section>
  );
}
