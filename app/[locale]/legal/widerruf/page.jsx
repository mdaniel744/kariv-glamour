import { notFound } from 'next/navigation';
import WithdrawalForm from '@/components/legal/WithdrawalForm';
import { COMPANY_DETAILS } from '@/lib/companyDetails';
import { localizedHref } from '@/lib/localizedHref';
import { localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { WITHDRAWAL_COPY } from '@/lib/withdrawalCopy';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();
  const { title, description } = WITHDRAWAL_COPY[locale];
  return localizedMetadata({
    locale, path: 'legal/widerruf', title, description, availableLocales: SUPPORTED_LOCALES,
  });
}

export default async function WithdrawalPage({ params }) {
  const { locale } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();
  const copy = WITHDRAWAL_COPY[locale];

  return (
    <article className="mx-auto max-w-2xl px-5 py-12 md:py-20">
      <h1 className="font-display text-4xl font-semibold">{copy.title}</h1>
      <p className="my-5 leading-relaxed">{copy.intro}</p>
      <WithdrawalForm copy={copy} />
      <aside className="mt-8 space-y-3 border-t border-border pt-5 text-sm leading-relaxed">
        <p>{copy.alternate} <a className="underline" href={'mailto:' + COMPANY_DETAILS.email}>{COMPANY_DETAILS.email}</a>{copy.returnAddress}</p>
        <p><a className="underline" href={localizedHref('/legal/returns-refund-policy', locale)}>{copy.returns}</a></p>
        <p>{copy.defective} <a className="underline" href={localizedHref('/customer-service', locale)}>{copy.complaint}</a>.</p>
      </aside>
    </article>
  );
}
