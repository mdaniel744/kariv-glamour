import { notFound, permanentRedirect } from 'next/navigation';
import { localizedHref } from '@/lib/localizedHref';
import LegalPageClient from '@/components/next-pages/LegalPageClient';
import { getLegalPageBySlug } from '@/lib/base44Server';
import { localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { germanEditorialField, indexableLegalLocales } from '@/lib/contentIndexing';
import { withoutPolicyUpdateDates } from '@/lib/legalPageFallbacks';

const legalTitles = { cs: 'Právní informace', de: 'Rechtliche Hinweise', en: 'Legal information', fr: 'Mentions légales', es: 'Aviso legal' };
const legalField = (page, key, locale) => locale === 'de' ? germanEditorialField(page, key) : page[key + '_' + locale];

export const revalidate = 3600;

async function legalPage(locale, slug) {
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();
  if (slug === 'agb' || slug === 'podminky') {
    permanentRedirect(localizedHref('/legal/terms-and-conditions', locale));
  }
  return getLegalPageBySlug(slug);
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const page = await legalPage(locale, slug);

  const availableLocales = indexableLegalLocales(page);
  if (!availableLocales.includes(locale)) {
    return localizedMetadata({
      locale,
      path: `legal/${slug}`,
      title: legalTitles[locale] || legalTitles.de,
      availableLocales,
      description: '',
      index: false,
    });
  }

  return localizedMetadata({
    locale,
    path: `legal/${slug}`,
    availableLocales,
    title: legalField(page, 'seoTitle', locale) || legalField(page, 'title', locale),
    description: legalField(page, 'seoDescription', locale),
    type: 'article',
  });
}

export default async function LegalRoute({ params }) {
  const { locale, slug } = await params;
  const page = await legalPage(locale, slug);
  if (!indexableLegalLocales(page).includes(locale)) notFound();

  return <LegalPageClient slug={slug} page={{
    locale,
    title: legalField(page, 'title', locale),
    content: withoutPolicyUpdateDates(legalField(page, 'content', locale)),
  }} />;
}
