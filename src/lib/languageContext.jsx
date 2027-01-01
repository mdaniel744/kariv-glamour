'use client';

import React, { createContext, useContext, useMemo } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createI18nInstance } from '@/lib/i18n';
import { DEFAULT_LOCALE, normalizeLocale } from '@/lib/locales';
import { localizedHref } from '@/lib/localizedHref';

const LanguageContext = createContext({ locale: DEFAULT_LOCALE, localePath: localizedHref });

export function LanguageProvider({ children, initialLocale = DEFAULT_LOCALE, dictionary }) {
  const locale = normalizeLocale(initialLocale);
  const i18n = useMemo(() => createI18nInstance(locale, dictionary), [locale, dictionary]);
  const language = useMemo(() => ({ locale, localePath: path => localizedHref(path, locale) }), [locale]);
  return (
    <LanguageContext.Provider value={language}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
