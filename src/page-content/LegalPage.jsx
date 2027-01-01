import React from 'react';
import LocalizedLink from '@/components/LocalizedLink';
import ReactMarkdown from 'react-markdown';
import { ChevronRight } from 'lucide-react';
import CompanyDetails from '@/components/legal/CompanyDetails';
import { useTranslation } from 'react-i18next';

function MarkdownLink({ node: _node, href = '', children, ...props }) {
  return (
    <LocalizedLink to={href} {...props}>
      {children}
    </LocalizedLink>
  );
}

function MarkdownTable({ node: _node, children, ...props }) {
  return (
    <div className="max-w-full overflow-x-auto rounded-xl border border-border">
      <table {...props}>{children}</table>
    </div>
  );
}

const markdownComponents = {
  a: MarkdownLink,
  table: MarkdownTable,
};

const labels = {
  de: { home: 'Start', withdraw: 'Vertrag widerrufen', guest: 'Auch für Gäste und ohne Anmeldung.' },
  en: { home: 'Home', withdraw: 'Withdraw from the contract', guest: 'Guest orders welcome. No sign-in required.' },
  cs: { home: 'Úvod', withdraw: 'Odstoupit od smlouvy', guest: 'I pro hosty bez přihlášení.' },
  fr: { home: 'Accueil', withdraw: 'Exercer mon droit de rétractation', guest: 'Aussi pour les invités, sans connexion.' },
  es: { home: 'Inicio', withdraw: 'Desistir del contrato', guest: 'También para invitados, sin iniciar sesión.' },
};

// The route resolves CMS and fallback content before rendering and only sends this language.
export default function LegalPage({ slug, initialPage: { title, content, locale } }) {
  const { t } = useTranslation();
  const copy = labels[locale];
  return (
    <div className="max-w-4xl mx-auto px-6 py-12 md:py-20 font-body">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[10px] tracking-[0.1em] uppercase text-muted-foreground mb-8">
        <LocalizedLink to="/" className="hover:text-foreground">{copy.home}</LocalizedLink>
        <ChevronRight size={10} />
        <span className="text-foreground">{title}</span>
      </div>

      <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-10">{title}</h1>
      {['returns-refund-policy', 'terms-and-conditions'].includes(slug) && (
        <div className="mb-8 flex flex-wrap items-center gap-4">
          <LocalizedLink to="/legal/widerruf" className="rounded bg-primary px-5 py-3 font-semibold text-primary-foreground">
            {copy.withdraw}
          </LocalizedLink>
          <span className="text-sm">{copy.guest}</span>
        </div>
      )}
      <CompanyDetails locale={locale} compact={slug !== 'impressum'} />
      {slug === 'authenticity-disclaimer' && (
        <section className="mb-10 rounded-2xl border border-border bg-card p-6 sm:p-8" aria-labelledby="seller-authenticity-checks">
          <h2 id="seller-authenticity-checks" className="mb-4 font-display text-2xl font-semibold text-foreground">
            {t('pages.authentication.sellerChecksTitle')}
          </h2>
          <div className="space-y-4 text-base leading-relaxed text-muted-foreground">
            <p>{t('pages.authentication.s2Desc')}</p>
            <p>{t('pages.authentication.s3Desc')}</p>
          </div>
        </section>
      )}
      <div className="legal-content">
        <ReactMarkdown components={markdownComponents}>{content}</ReactMarkdown>
      </div>
    </div>
  );
}
