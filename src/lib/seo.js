import { DEFAULT_LOCALE, OPEN_GRAPH_LOCALES, localizedValue, languagePath, languageUrls, SUPPORTED_LOCALES } from './locales.js';
export { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './locales.js';
export const SITE_NAME = 'Kariv Glamour';
// Public identity is deliberately independent of preview hosts and obsolete
// deployment environment values. The owner selected 24kariv.com.
export const CANONICAL_SITE_URL = 'https://24kariv.com';

export function getSiteUrl() {
  return CANONICAL_SITE_URL;
}

export function dealerProfileUrl(dealerId, locale = DEFAULT_LOCALE) {
  return getSiteUrl() + languagePath('/dealer-profile/' + encodeURIComponent(dealerId), locale);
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
  const canonical = languagePath(path, locale);
  const indexable = Boolean(index && SUPPORTED_LOCALES.includes(locale) && availableLocales.includes(locale) && isSearchIndexingEnabled());
  const languages = indexable && availableLocales.length > 1 ? languageUrls(path, availableLocales) : undefined;
  const images = image ? [{ url: image, ...(imageAlt && { alt: imageAlt }) }] : undefined;
  const documentTitle = typeof title === 'string' && title.toLowerCase().includes(SITE_NAME.toLowerCase())
    ? { absolute: title }
    : title;

  return {
    title: documentTitle,
    description,
    alternates: { canonical, ...(languages && { languages }) },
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
      locale: OPEN_GRAPH_LOCALES[locale] || OPEN_GRAPH_LOCALES.de,
      ...(languages && { alternateLocale: availableLocales.filter(tag => tag !== locale).map(tag => OPEN_GRAPH_LOCALES[tag]) }),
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
