'use client';

import { useLanguage } from '@/lib/languageContext';
import Link from 'next/link';

export default function NotFound() {
  const { locale, localePath } = useLanguage();
  const [title, detail, action] = {
    de: ['Seite nicht gefunden', 'Diese Seite ist nicht verfügbar.', 'Aktuelle Uhrenangebote ansehen'],
    en: ['Page not found', 'This page is unavailable.', 'Browse watches'],
    cs: ['Stránka nenalezena', 'Tato stránka není dostupná.', 'Prohlédnout hodinky'],
    fr: ['Page introuvable', 'Cette page est indisponible.', 'Voir les montres'],
    es: ['Página no encontrada', 'Esta página no está disponible.', 'Ver relojes'],
  }[locale];
  return (
    <section className="mx-auto max-w-3xl px-6 py-20">
      <h1 className="mb-4 text-3xl font-semibold">{title}</h1>
      <p className="mb-6">{detail}</p>
      <Link className="text-primary underline" href={localePath('/shop')}>{action}</Link>
    </section>
  );
}
