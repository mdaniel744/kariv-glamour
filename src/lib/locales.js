// Language tags use ISO 639-1: Czech is `cs`; CZ is the country code.
export const SUPPORTED_LOCALES = ['de', 'en', 'cs', 'fr', 'es'];
export const DEFAULT_LOCALE = 'de';
export const PRODUCT_SOURCE_LOCALE = 'en';
export const LOCALE_TAGS = { de: 'de-DE', en: 'en-GB', cs: 'cs-CZ', fr: 'fr-FR', es: 'es-ES' };
export const OPEN_GRAPH_LOCALES = { de: 'de_DE', en: 'en_US', cs: 'cs_CZ', fr: 'fr_FR', es: 'es_ES' };

export function normalizeLocale(value, fallback = DEFAULT_LOCALE) {
  const locale = String(value || '').trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LOCALES.includes(locale) ? locale : fallback;
}

export function localizedValue(record, fieldName, locale = DEFAULT_LOCALE, fallback = '') {
  if (!record) return fallback;
  const selected = normalizeLocale(locale);
  return record[`${fieldName}_${selected}`] || record[fieldName]
    || record[`${fieldName}_en`] || record[`${fieldName}_de`] || record[`${fieldName}_cs`] || fallback;
}

// The existing unprefixed URLs stay canonical in German. Do not infer the
// response language from a cookie, the browser or the visitor's location.
export function localePrefix(locale) {
  return locale === DEFAULT_LOCALE || !SUPPORTED_LOCALES.includes(locale) ? '' : '/' + locale;
}

export function languagePath(path, locale) {
  const prefix = localePrefix(locale);
  const suffix = String(path || '').replace(/^\/+/, '');
  return prefix && (!suffix || /^[?#]/.test(suffix)) ? prefix + suffix : prefix + '/' + suffix;
}

export function languageUrls(path, locales = SUPPORTED_LOCALES) {
  const entries = SUPPORTED_LOCALES.filter(lang => locales.includes(lang)).map(lang => [lang, languagePath(path, lang)]);
  if (locales.includes(DEFAULT_LOCALE)) entries.push(['x-default', languagePath(path, DEFAULT_LOCALE)]);
  return Object.fromEntries(entries);
}
