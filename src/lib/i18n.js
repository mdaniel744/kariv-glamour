import i18n, { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import deCommon from '@/locales/de/common.json';
import deNavigation from '@/locales/de/navigation.json';
import deProducts from '@/locales/de/products.json';
import deFilters from '@/locales/de/filters.json';
import deAdmin from '@/locales/de/admin.json';
import deBrandComponents from '@/locales/de/brandComponents.json';
import { DEFAULT_LOCALE } from '@/lib/locales';

export const i18nConfig = {
  resources: {
    de: {
      common: deCommon,
      navigation: deNavigation,
      products: deProducts,
      filters: deFilters,
      admin: deAdmin,
      brandComponents: deBrandComponents,
    },
  },
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: [DEFAULT_LOCALE],
  defaultNS: 'common',
  ns: ['common', 'navigation', 'products', 'filters', 'admin', 'brandComponents'],
  interpolation: {
    escapeValue: false,
  },
  initImmediate: false,
};

i18n.use(initReactI18next).init(i18nConfig);

export function createI18nInstance() {
  const instance = createInstance();
  instance.use(initReactI18next).init(i18nConfig);
  return instance;
}

export default i18n;
