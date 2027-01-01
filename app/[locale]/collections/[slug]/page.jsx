import { localizedHref } from '@/lib/localizedHref';
import { notFound, permanentRedirect } from 'next/navigation';
import { SUPPORTED_LOCALES } from '@/lib/seo';
import { legacyCollectionDestination } from '@/lib/legacyCollectionSearch';

export default async function LegacyCollectionAlias({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();
  const destination = legacyCollectionDestination(slug);
  if (!destination) notFound();
  permanentRedirect(localizedHref(destination, locale));
}
