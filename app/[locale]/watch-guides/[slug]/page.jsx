import { localizedHref } from '@/lib/localizedHref';
import { permanentRedirect, notFound } from 'next/navigation';
import { getPublishedGuide } from '@/lib/publishedGuides';
import { resolveGuideDestination } from '@/lib/legacyStorefront';
import { SUPPORTED_LOCALES } from '@/lib/seo';

export default async function LegacyWatchGuideAlias({ params }) {
  const { locale, slug } = await params;
  if (!SUPPORTED_LOCALES.includes(locale)) notFound();
  const destination = await resolveGuideDestination(slug, true, getPublishedGuide);
  if (!destination) notFound();
  permanentRedirect(localizedHref(destination, locale));
}
