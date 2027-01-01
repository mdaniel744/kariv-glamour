import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

// One instance per rendered language. Never change the language of a shared
// instance during SSR, where requests can overlap.
export function createI18nInstance(locale, dictionary) {
  const instance = createInstance();
  instance.use(initReactI18next).init({
    resources: { [locale]: dictionary },
    lng: locale,
    fallbackLng: false,
    supportedLngs: [locale],
    defaultNS: 'common',
    ns: Object.keys(dictionary),
    interpolation: { escapeValue: false },
    initImmediate: false,
  });
  return instance;
}
