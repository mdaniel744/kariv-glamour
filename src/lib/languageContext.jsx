import React, { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createI18nInstance } from '@/lib/i18n';
import { DEFAULT_LOCALE } from '@/lib/locales';
import { localizedHref } from '@/lib/localizedHref';

const storefront = Object.freeze({ locale: DEFAULT_LOCALE, localePath: localizedHref });

export function LanguageProvider({ children }) {
  const [i18n] = useState(createI18nInstance);
  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}

export function useLanguage() {
  return storefront;
}
