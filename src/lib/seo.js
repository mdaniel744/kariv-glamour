import { DEFAULT_LOCALE, OPEN_GRAPH_LOCALES, localizedValue } from './locales.js';
export { DEFAULT_LOCALE } from './locales.js';
// Public route generation is independent of the languages retained in the catalogue.
export const SUPPORTED_LOCALES = [DEFAULT_LOCALE];
export const SITE_NAME = 'Kariv Glamour';
// Public identity is deliberately independent of preview hosts and obsolete
// deployment environment values. The owner selected 24kariv.com.
export const CANONICAL_SITE_URL = 'https://24kariv.com';

export function getSiteUrl() {
  return CANONICAL_SITE_URL;
}

export function dealerProfileUrl(dealerId) {
  return `${getSiteUrl()}/dealer-profile/${encodeURIComponent(dealerId)}`;
}

export function localizedField(record, fieldName, locale = DEFAULT_LOCALE) {
  if (!record) return '';
  return localizedValue(record, fieldName, locale);
}

export function localizedArray(record, fieldName, locale = DEFAULT_LOCALE) {
  const value = localizedField(record, fieldName, locale);
  return Array.isArray(value) ? value : [];
}

export function isSearchIndexingEnabled() {
  return !['1', 'true'].includes(process.env.KARIV_NOINDEX?.toLowerCase())
    && process.env.NODE_ENV !== 'development'
    && !['preview', 'development'].includes(process.env.VERCEL_ENV);
}

export function localizedMetadata({
  locale,
  path,
  title,
  description,
  image,
  imageAlt = '',
  type = 'website',
  index = true,
  availableLocales = SUPPORTED_LOCALES,
}) {
  const canonical = `/${String(path || '').replace(/^\/+/, '')}`;
  const indexable = index && locale === DEFAULT_LOCALE && availableLocales.includes(DEFAULT_LOCALE) && isSearchIndexingEnabled();
  const images = image ? [{ url: image, ...(imageAlt && { alt: imageAlt }) }] : undefined;
  const documentTitle = typeof title === 'string' && title.toLowerCase().includes(SITE_NAME.toLowerCase())
    ? { absolute: title }
    : title;

  return {
    title: documentTitle,
    description,
    alternates: { canonical },
    robots: {
      index: indexable,
      follow: true,
      googleBot: {
        index: indexable,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    openGraph: {
      title,
      description,
      type,
      siteName: SITE_NAME,
      locale: OPEN_GRAPH_LOCALES[DEFAULT_LOCALE],
      url: canonical,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: imageAlt ? images : image ? [image] : undefined,
    },
  };
}

export function safeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
