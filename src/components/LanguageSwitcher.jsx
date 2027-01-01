'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Check, ChevronDown, Globe2 } from 'lucide-react';
import { useLanguage } from '@/lib/languageContext';
import { localizedHref } from '@/lib/localizedHref';
import { SUPPORTED_LOCALES } from '@/lib/locales';

const languages = {
  de: { code: 'DE', label: 'Deutsch', change: 'Sprache ändern' },
  en: { code: 'EN', label: 'English', change: 'Change language' },
  cs: { code: 'CZ', label: 'Čeština', change: 'Změnit jazyk' },
  fr: { code: 'FR', label: 'Français', change: 'Changer de langue' },
  es: { code: 'ES', label: 'Español', change: 'Cambiar de idioma' },
};

function LanguageLinks({ path }) {
  const { locale } = useLanguage();
  return (
    <ul className="absolute right-0 top-full z-10 mt-1 w-48 overflow-hidden rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
      {SUPPORTED_LOCALES.map((language) => {
        const active = locale === language;
        return (
          <li key={language}>
            <a
              lang={language}
              hrefLang={language}
              href={localizedHref(path, language)}
              aria-current={active ? 'page' : undefined}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-primary aria-[current=page]:bg-secondary/70"
            >
              <span aria-hidden="true" className="w-5 text-[10px] tracking-wide text-muted-foreground">{languages[language].code}</span>
              {languages[language].label}
              {active && <Check size={15} className="ml-auto" aria-hidden="true" />}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function CurrentPageLinks({ pathname }) {
  const search = useSearchParams();
  const [hash, setHash] = useState('');
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    update();
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, [pathname, search]);

  // Keep repeated filters and pagination, never replay Clerk callbacks or internal navigation parameters.
  const query = new URLSearchParams();
  search?.forEach((value, key) => {
    if (!key.startsWith('__clerk_') && key !== '__dev_session' && key !== '_rsc') query.append(key, value);
  });
  return <LanguageLinks path={pathname + (query.size ? '?' + query : '') + hash} />;
}

export default function LanguageSwitcher() {
  const { locale } = useLanguage();
  const current = languages[locale];
  const pathname = usePathname() || '/';
  const menu = useRef(null);
  const summary = useRef(null);

  useEffect(() => {
    const closeOutside = (event) => {
      if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, []);

  return (
    <details
      ref={menu}
      key={pathname}
      className="group relative shrink-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menu.current?.open) {
          menu.current.open = false;
          summary.current?.focus();
        }
      }}
    >
      <summary
        ref={summary}
        aria-label={current.change + ' · ' + current.label}
        title={current.change}
        className="flex h-10 cursor-pointer list-none items-center gap-1 rounded-md px-1 text-xs font-semibold tracking-wide hover:text-primary focus-visible:outline-primary md:gap-1.5 [&::-webkit-details-marker]:hidden"
      >
        <Globe2 size={16} aria-hidden="true" className="hidden min-[370px]:block" />
        {current.code}
        <ChevronDown size={12} aria-hidden="true" className="transition-transform group-open:rotate-180" />
      </summary>
      <Suspense fallback={<LanguageLinks path={pathname} />}>
        <CurrentPageLinks pathname={pathname} />
      </Suspense>
    </details>
  );
}
