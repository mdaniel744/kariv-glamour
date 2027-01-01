import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import LocalizedLink from '@/components/LocalizedLink';
import { useLanguage } from '@/lib/languageContext';
import { ArrowRight, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import MediaImage from '@/components/shared/MediaImage';
import styles from './Showcase.module.css';

const shortcuts = [
  ['components.categoryGrid.automatic.title', '/shop?movementType=Automatic'],
  ['components.categoryGrid.vintage.title', '/shop?isVintage=true'],
  ['components.categoryGrid.underTen.title', '/shop?priceMax=10000'],
  ['components.brandMarquee.viewAll', '/brands'],
];

export default function HeroSection() {
  const { t } = useTranslation();
  const router = useRouter();
  const { localePath } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');

  const submitSearch = (event) => {
    event.preventDefault();
    const query = searchQuery.trim();
    router.push(localePath(query ? `/shop?search=${encodeURIComponent(query)}` : '/shop'));
  };

  return (
    <section data-site-hero="home" className="relative w-full overflow-hidden border-b border-[#dce5df] bg-[#fbfcfa] text-[#10231d] dark:border-[#263747] dark:bg-[#0d1824] dark:text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_82%_38%,rgba(201,220,211,0.58),transparent_31%),linear-gradient(135deg,#ffffff_0%,#f8faf7_57%,#edf4ef_100%)] dark:bg-[radial-gradient(circle_at_83%_40%,rgba(98,114,128,0.22),transparent_32%),linear-gradient(135deg,#121e2b_0%,#0d1824_56%,#09121c_100%)]" />

      <div className="relative z-10 mx-auto grid min-w-0 max-w-7xl items-center gap-1 px-4 pb-7 pt-10 sm:gap-6 sm:px-7 sm:py-12 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:px-8 lg:gap-8 lg:px-12 lg:py-14">
        <div className={`${styles.intro} min-w-0 w-full max-w-3xl`}>
          <span className="mb-5 hidden items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#8a672e] dark:text-[#d9b56d] sm:inline-flex">
            <span className="h-px w-8 bg-primary dark:bg-[#d9b56d]" />
            {t('components.hero.slide1.eyebrow')}
          </span>

          <h1 className="mb-5 max-w-full break-words font-display text-[clamp(1.85rem,9.7vw,3rem)] font-semibold leading-[1.04] tracking-[-0.05em] text-primary dark:text-white sm:max-w-3xl sm:text-5xl sm:tracking-[-0.055em] md:mb-6 md:text-[clamp(2.25rem,5.3vw,4.25rem)] md:tracking-[-0.06em]">
            {t('components.hero.slide1.opening')}{' '}<br />
            {t('components.hero.slide1.or')}{' '}<span className="text-[#926b2b] dark:text-[#d9b56d]">{t('components.hero.slide1.highlight')}</span>
          </h1>

          <p className="hidden max-w-xl text-lg leading-8 text-[#496057] dark:text-[#d0d8df] md:block">
            {t('components.hero.slide1.description')}
          </p>

          <form
            action={localePath('/shop')}
            method="get"
            onSubmit={submitSearch}
            role="search"
            aria-label={t('components.hero.searchLabel')}
            className="mt-6 flex min-w-0 w-full max-w-full items-stretch overflow-hidden rounded-xl border border-[#b9cbc2] bg-white/90 p-1.5 shadow-[0_18px_55px_rgba(15,62,48,0.12)] backdrop-blur-md dark:border-[#526675] dark:bg-[#111e2a]/90 dark:shadow-[0_18px_55px_rgba(0,0,0,0.24)] sm:max-w-2xl md:mt-8 focus-within:ring-2 focus-within:ring-primary/60"
          >
            <label htmlFor="home-watch-search" className="sr-only">{t('components.hero.searchLabel')}</label>
            <div className="flex min-w-0 flex-1 items-center gap-3 px-3 md:px-4">
              <Search size={19} aria-hidden="true" className="hidden sm:block flex-shrink-0 text-primary dark:text-[#d9b56d]" strokeWidth={1.7} />
              <input
                type="search"
                name="search"
                id="home-watch-search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t('components.hero.searchPlaceholder')}
                className="min-w-0 w-full flex-1 bg-transparent py-3 text-base text-foreground outline-none placeholder:text-[#5d7168] dark:text-white dark:placeholder:text-[#9eacb7] md:py-4"
              />
            </div>
            <button
              type="submit"
              aria-label={t('components.hero.searchCta')}
              className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-primary px-0 text-xs font-semibold uppercase tracking-[0.12em] text-primary-foreground transition-colors hover:bg-[#174f3f] sm:h-auto sm:w-auto sm:rounded-md sm:px-5 md:px-4 lg:px-7 dark:hover:bg-[#e7eee9]"
            >
              <span className="hidden sm:inline">{t('components.hero.searchCta')}</span>
              <Search size={18} aria-hidden="true" className="sm:hidden" />
            </button>
          </form>

          <div className="mt-5 hidden flex-wrap items-center gap-2.5 md:flex">
            <span className="mr-1 text-xs font-medium text-[#60766c] dark:text-[#b9c5cf]">{t('components.hero.popularSearches')}</span>
            {shortcuts.map(([label, href]) => (
              <LocalizedLink key={href} to={href} className="rounded-full border border-[#ccd9d2] bg-white/70 px-3 py-1.5 text-xs font-medium text-[#315247] hover:border-primary hover:text-primary dark:border-[#526675] dark:bg-white/5 dark:text-[#d8dfe5] dark:hover:border-white dark:hover:text-white">
                {t(label)}
              </LocalizedLink>
            ))}
          </div>

          <LocalizedLink
            to="/shop"
            className="mt-7 hidden items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary transition-colors hover:text-[#9b7333] dark:text-white dark:hover:text-[#d9b56d] md:inline-flex"
          >
            {t('components.hero.slide1.cta')}
            <ArrowRight size={13} aria-hidden="true" />
          </LocalizedLink>
        </div>

        <div className={`${styles.watches} relative mx-auto flex min-h-[200px] w-full max-w-[300px] items-center justify-center overflow-hidden sm:min-h-[340px] sm:max-w-[540px] sm:overflow-visible md:min-h-0 md:aspect-square lg:min-h-[440px]`}>
          <div className="absolute inset-x-[8%] inset-y-[12%] rounded-[50%] bg-white/70 shadow-[0_35px_90px_rgba(19,66,52,0.14)] ring-1 ring-[#b99354]/20 dark:bg-white/[0.07] dark:shadow-[0_35px_90px_rgba(0,0,0,0.28)] dark:ring-[#d9b56d]/20 sm:inset-[8%] sm:rounded-full" />
          <MediaImage src="/media/home/patek-nautilus.webp" alt="" aria-hidden="true" width={420} height={420} sizes="(max-width: 767px) 230px, (max-width: 1279px) 19vw, 230px" quality={80} className={`${styles.leftWatch} absolute left-[1%] top-[18%] z-10 hidden h-[44%] w-[44%] -rotate-12 object-contain opacity-75 mix-blend-multiply drop-shadow-[0_24px_24px_rgba(20,45,37,0.18)] dark:mix-blend-normal dark:drop-shadow-[0_24px_24px_rgba(0,0,0,0.34)] sm:block`} />
          <MediaImage src="/media/home/cartier-santos.webp" alt="" aria-hidden="true" width={420} height={420} sizes="(max-width: 767px) 210px, (max-width: 1279px) 17vw, 210px" quality={80} className={`${styles.rightWatch} absolute bottom-[10%] right-[0%] z-20 hidden h-[40%] w-[40%] rotate-12 object-contain opacity-80 mix-blend-multiply drop-shadow-[0_24px_24px_rgba(20,45,37,0.18)] dark:mix-blend-normal dark:drop-shadow-[0_24px_24px_rgba(0,0,0,0.34)] sm:block`} />
          <MediaImage src="/media/home/rolex-submariner.webp" alt={t('components.hero.imageAlt')} width={720} height={720} sizes="(max-width: 639px) 190px, (max-width: 767px) 380px, (max-width: 1279px) 32vw, 380px" quality={76} priority fetchPriority="high" className={`${styles.centerWatch} relative z-30 h-[190px] w-[68%] max-w-[190px] object-contain mix-blend-multiply drop-shadow-[0_28px_26px_rgba(20,45,37,0.24)] dark:mix-blend-normal dark:drop-shadow-[0_28px_26px_rgba(0,0,0,0.38)] sm:h-auto sm:w-[72%] sm:max-w-none`} />
        </div>
      </div>
    </section>
  );
}
