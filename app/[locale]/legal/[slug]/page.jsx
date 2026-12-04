import { notFound } from 'next/navigation';
import LegalPageClient from '@/components/next-pages/LegalPageClient';
import { getLegalPageBySlug } from '@/lib/base44Server';
import { localizedMetadata, SUPPORTED_LOCALES } from '@/lib/seo';
import { germanEditorialField, indexableLegalLocales } from '@/lib/contentIndexing';

export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const page = await getLegalPageBySlug(slug);

  if (!indexableLegalLocales(page).includes(locale)) {
    return localizedMetadata({
      locale,
      path: `legal/${slug}`,
      title: locale === 'cs' ? 'Právní informace' : locale === 'de' ? 'Rechtliche Hinweise' : 'Legal information',
      description: '',
      index: false,
    });
  }

  return localizedMetadata({
    locale,
    path: `legal/${slug}`,
    title: germanEditorialField(page, 'seoTitle') || germanEditorialField(page, 'title'),
    description: germanEditorialField(page, 'seoDescription'),
    type: 'article',
  });
}

export default async function LegalRoute({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();

  const page = await getLegalPageBySlug(slug);
  if (!indexableLegalLocales(page).includes(locale)) notFound();

  return <LegalPageClient slug={slug} page={page} />;
}
