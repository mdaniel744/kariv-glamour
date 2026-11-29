import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Camera, ClipboardList, Watch, ShieldCheck, ChevronRight } from 'lucide-react';
import LocalizedLink from '@/components/LocalizedLink';
import SEO from '@/components/SEO';
import { useLanguage } from '@/lib/languageContext';
import { buildSellTradeEnquiry } from '@/lib/sellTradeEnquiry';

const inputClass = 'w-full bg-card border border-border px-4 py-3 text-base text-foreground outline-none focus:border-primary';
const linkClass = 'text-primary underline underline-offset-4';
const fields = [
  { name: 'name', label: 'placeholderName', required: true, maxLength: 100, autoComplete: 'name' },
  { name: 'email', label: 'placeholderEmail', required: true, maxLength: 254, autoComplete: 'email', type: 'email' },
  { name: 'brand', label: 'placeholderBrand', required: true, maxLength: 120 },
  { name: 'model', label: 'placeholderModel', maxLength: 120 },
  { name: 'reference', label: 'placeholderReference', maxLength: 120 },
  { name: 'year', label: 'placeholderYear', maxLength: 20 },
];

export default function SellTrade() {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const copy = t('pages.sellTrade', { returnObjects: true });
  const [status, setStatus] = useState('idle');
  const sending = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending.current) return;
    const enquiry = buildSellTradeEnquiry(new FormData(event.currentTarget), copy, locale);
    sending.current = true;
    setStatus('sending');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(enquiry),
      });
      const result = response.ok && await response.json();
      setStatus(result?.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    } finally {
      sending.current = false;
    }
  }

  const steps = [
    { Icon: Watch, title: copy.s1Title, description: copy.s1Desc },
    { Icon: Camera, title: copy.s2Title, description: copy.s2Desc },
    { Icon: ClipboardList, title: copy.s3Title, description: copy.s3Desc },
  ];

  return (
    <div className="font-body">
      <SEO title={t('common:seo.sellTrade.title')} description={t('common:seo.sellTrade.description')} />
      <div className="max-w-7xl mx-auto px-6 pt-8 flex items-center gap-2 text-[10px] tracking-[0.1em] uppercase text-muted-foreground">
        <LocalizedLink to="/" className="hover:text-foreground">{t('common:home')}</LocalizedLink>
        <ChevronRight size={10} aria-hidden="true" />
        <span className="text-foreground">{copy.breadcrumb}</span>
      </div>
      <header className="max-w-4xl mx-auto px-6 py-16 md:py-24 text-center">
        <h1 className="font-display text-4xl md:text-6xl font-bold text-foreground tracking-tight mb-6">{copy.heroTitle}</h1>
        <p className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">{copy.heroDesc}</p>
      </header>

      <section className="border-t border-border py-12">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="font-display text-2xl font-semibold text-center mb-8">{copy.prepareTitle}</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {steps.map(({ Icon, title, description }) => (
              <div key={title} className="text-center border border-border p-7">
                <Icon size={28} className="text-primary mx-auto mb-4" strokeWidth={1.5} aria-hidden="true" />
                <h3 className="text-lg font-semibold mb-3">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center"><LocalizedLink to="/guides/what-box-and-papers-mean-for-luxury-watches#seller-inventory" className={linkClass}>{copy.inventoryLink}</LocalizedLink></p>
        </div>
      </section>

      <section className="border-t border-border py-16">
        <div className="max-w-2xl mx-auto px-6">
          <h2 className="font-display text-2xl md:text-3xl font-semibold mb-6">{copy.formTitle}</h2>
          {status === 'sent' ? (
            <div role="status" className="text-center p-8 border border-primary/30">
              <ShieldCheck size={32} className="text-primary mx-auto mb-4" aria-hidden="true" />
              <p className="font-semibold mb-2">{copy.formSuccessTitle}</p>
              <p className="text-sm text-muted-foreground">{copy.formSuccessDesc}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid md:grid-cols-2 gap-5">
                {fields.map(({ name, label, ...options }) => (
                  <label key={name} className="grid gap-1.5 text-sm">
                    <span>{copy[label]}{options.required && ' *'}</span>
                    <input name={name} className={inputClass} {...options} />
                  </label>
                ))}
              </div>
              <label className="grid gap-1.5 text-sm">
                <span>{copy.placeholderCondition}</span>
                <select name="condition" className={inputClass} defaultValue="">
                  <option value="">{copy.chooseCondition}</option>
                  {['New', 'Unworn', 'Excellent', 'Very Good', 'Good', 'Vintage'].map(condition => (
                    <option key={condition} value={t(`products:conditions.${condition}`)}>{t(`products:conditions.${condition}`)}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm">
                <span>{copy.placeholderDetails}</span>
                <textarea name="description" rows={5} maxLength={2500} className={inputClass} />
              </label>
              <input type="text" name="companyWebsite" aria-hidden="true" autoComplete="off" tabIndex={-1} className="hidden" />
              {status === 'error' && <p role="alert">{copy.error} <LocalizedLink to="/customer-service" className={linkClass}>{copy.contactLink}</LocalizedLink></p>}
              <button type="submit" disabled={status === 'sending'} className="w-full bg-primary text-primary-foreground text-[11px] tracking-[0.15em] uppercase font-medium py-4 hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2">
                {status === 'sending' ? copy.sending : copy.submit} <ArrowRight size={14} aria-hidden="true" />
              </button>
            </form>
          )}
          <p className="mt-8 text-sm text-muted-foreground">{copy.dealerText} <LocalizedLink to="/portal/become-dealer" className={linkClass}>{copy.dealerLink}</LocalizedLink></p>
        </div>
      </section>
    </div>
  );
}
