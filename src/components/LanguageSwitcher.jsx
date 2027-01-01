'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Check, ChevronDown } from 'lucide-react';
import { useLanguage } from '@/lib/languageContext';
import { localizedHref } from '@/lib/localizedHref';
import { SUPPORTED_LOCALES } from '@/lib/locales';

const languages = {
  de: { label: 'Deutsch', change: 'Sprache ändern' },
  en: { label: 'English', change: 'Change language' },
  cs: { label: 'Čeština', change: 'Změnit jazyk' },
  fr: { label: 'Français', change: 'Changer de langue' },
  es: { label: 'Español', change: 'Cambiar de idioma' },
};

// Inline artwork keeps the flag visible on systems without flag emoji fonts.
function FlagIcon({ locale }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-flag={locale}
      viewBox="0 0 60 36"
      preserveAspectRatio="none"
      width="24"
      height="16"
      className="shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10 dark:ring-white/20"
    >
      {flags[locale]}
    </svg>
  );
}

const flags = {
  de: (
    <>
      <rect width="60" height="12" fill="#000" />
      <rect y="12" width="60" height="12" fill="#DD0000" />
      <rect y="24" width="60" height="12" fill="#FFCE00" />
    </>
  ),
  en: (
    <>
      <rect width="60" height="36" fill="#012169" />
      <path d="M0 0 60 36M60 0 0 36" stroke="#fff" strokeWidth="7.2" />
      <path d="M0 0 30 18H25.3L0 2.8ZM60 0 30 18V15.2L55.3 0ZM60 36 30 18H34.7L60 33.2ZM0 36 30 18V20.8L4.7 36Z" fill="#C8102E" />
      <path d="M30 0v36M0 18h60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0v36M0 18h60" stroke="#C8102E" strokeWidth="7.2" />
    </>
  ),
  cs: (
    <>
      <rect width="60" height="18" fill="#fff" />
      <rect y="18" width="60" height="18" fill="#D7141A" />
      <path d="M0 0 30 18 0 36Z" fill="#11457E" />
    </>
  ),
  fr: (
    <>
      <rect width="20" height="36" fill="#002654" />
      <rect x="20" width="20" height="36" fill="#fff" />
      <rect x="40" width="20" height="36" fill="#ED2939" />
    </>
  ),
  es: (
    <>
      <rect width="60" height="36" fill="#AA151B" />
      <rect y="9" width="60" height="18" fill="#F1BF00" />
      <path d="M14 16v8m12-8v8" stroke="#fff" strokeWidth="2" />
      <path d="M16 16h8v5a4 4 0 0 1-8 0zM16 12l2 1 2-2 2 2 2-1-1 3h-6z" fill="#AA151B" />
      <path d="M20 16h4v4h-4zM16 20h4v4q-4 0-4-4" fill="#fff" />
      <circle cx="20" cy="20" r="1.6" fill="#003B80" />
    </>
  ),
};

function LanguageLinks({ path }) {
  const { locale } = useLanguage();
  return (
    <ul className="absolute -right-10 top-full z-[70] mt-2 w-[184px] origin-top-right overflow-hidden rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150 md:right-0">
      {SUPPORTED_LOCALES.map((language) => {
        const active = locale === language;
        return (
          <li key={language}>
            <a
              lang={language}
              hrefLang={language}
              href={localizedHref(path, language)}
              aria-current={active ? 'page' : undefined}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50 aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
            >
              <FlagIcon locale={language} />
              <span className="flex-1">{languages[language].label}</span>
              {active && <Check size={16} strokeWidth={2.5} aria-hidden="true" />}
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
      className="group relative z-[70] shrink-0"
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
        className="flex h-11 cursor-pointer list-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 md:h-9 [&::-webkit-details-marker]:hidden"
      >
        <span className="flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-2 text-foreground shadow-sm transition-colors hover:border-primary/50 hover:bg-secondary group-open:border-primary/40 group-open:bg-primary/5">
          <FlagIcon locale={locale} />
          <ChevronDown size={14} aria-hidden="true" className="text-muted-foreground motion-safe:transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <Suspense fallback={<LanguageLinks path={pathname} />}>
        <CurrentPageLinks pathname={pathname} />
      </Suspense>
    </details>
  );
}
