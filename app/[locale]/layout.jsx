import { DICTIONARIES } from '@/lib/storefrontDictionaries';
import '@/index.css';
import { notFound } from 'next/navigation';
import { ClerkProvider } from '@clerk/nextjs';
import SiteChrome from '@/components/layout/SiteChrome';
import GoogleAdsConsent from '@/components/layout/GoogleAdsConsent';
import Providers from '../providers';
import '@/fonts/poppins.css';
import { getSiteUrl, isSearchIndexingEnabled, SITE_NAME } from '@/lib/seo';
import { publicSeoCopy } from '@/lib/publicPageMetadata';
import { OPEN_GRAPH_LOCALES, SUPPORTED_LOCALES } from '@/lib/locales';
import { googleAdsBootstrap } from '@/lib/googleAdsTag';

const themeInitializationScript = `
  (() => {
    try {
      const savedPreference = localStorage.getItem('kariv-theme-preference');
      const preference = ['system', 'light', 'dark'].includes(savedPreference) ? savedPreference : 'system';
      const theme = preference === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : preference;
      document.documentElement.classList.toggle('dark', theme === 'dark');
      document.documentElement.style.colorScheme = theme;
    } catch (_) {}
  })();
`;

const sharedMetadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: SITE_NAME,
    template: `%s | ${SITE_NAME}`,
  },
  applicationName: SITE_NAME,
  icons: {
    icon: [
      {
        url: '/logos/kariv-emblem-light-icon.png',
        type: 'image/png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/logos/kariv-emblem-dark-icon.png',
        type: 'image/png',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: '/logos/kariv-emblem-light-icon.png',
  },
  verification: {
    google: '4OzTksrDE0TTdalip4DhOPFHOiphvlyRu5-3QyOUf_c',
  },
};

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const { title, description } = publicSeoCopy(locale, 'home');
  return {
    ...sharedMetadata,
    ...(!isSearchIndexingEnabled() && { robots: { index: false, follow: false } }),
    description,
    openGraph: { siteName: SITE_NAME, type: 'website', locale: OPEN_GRAPH_LOCALES[locale], title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map(locale => ({ locale }));
}

export default async function LocaleLayout({ children, params }) {
  const { locale } = await params;

  if (!SUPPORTED_LOCALES.includes(locale)) {
    notFound();
  }

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <link rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href="/fonts/poppins/latin-400.3dc5d0c524.woff2" />
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
        <script id="kariv-google-ads-tag" dangerouslySetInnerHTML={{ __html: googleAdsBootstrap() }} />
      </head>
      <body data-next-native="true">
        <ClerkProvider>
          <Providers initialLocale={locale} dictionary={DICTIONARIES[locale]}>
            <SiteChrome>{children}</SiteChrome>
            <GoogleAdsConsent />
          </Providers>
        </ClerkProvider>
      </body>
    </html>
  );
}
