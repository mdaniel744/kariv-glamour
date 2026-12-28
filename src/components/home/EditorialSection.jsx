import React from 'react';
import LocalizedLink from '@/components/LocalizedLink';
import { ArrowRight } from 'lucide-react';
import SectionHeading from '@/components/shared/SectionHeading';
import { useTranslation } from 'react-i18next';
import MediaImage from '@/components/shared/MediaImage';

const photos = [
  '/brand-assets/rolex/rolex-watchmaking.avif',
  '/brand-assets/rolex/rolex-box-and-papers.webp',
  '/brand-assets/breitling/page/breitling-navitimer-collector-guide.optimized.webp',
];

export default function EditorialSection() {
  const { t } = useTranslation();

  const guides = [
    { slug: 'how-to-safely-buy-a-pre-owned-luxury-watch', titleKey: 'components.editorialSection.guide1.title', excerptKey: 'components.editorialSection.guide1.excerpt', tagKey: 'components.editorialSection.guide1.tag' },
    { slug: 'what-box-and-papers-mean-for-luxury-watches', titleKey: 'components.editorialSection.guide2.title', excerptKey: 'components.editorialSection.guide2.excerpt', tagKey: 'components.editorialSection.guide2.tag' },
    { slug: 'are-pre-owned-luxury-watches-a-good-investment', titleKey: 'components.editorialSection.guide3.title', excerptKey: 'components.editorialSection.guide3.excerpt', tagKey: 'components.editorialSection.guide3.tag' }
  ];

  return (
    <section className="py-16 md:py-24 relative">
      <div className="relative max-w-7xl mx-auto px-6">
        <SectionHeading index="06" title={t('components.editorialSection.title')} subtitle={t('components.editorialSection.subtitle')} linkTo="/guides" />
        <div className="grid md:grid-cols-3 gap-8">
          {guides.map((guide, index) => (
            <LocalizedLink key={guide.slug} to={`/guides/${guide.slug}`} className="group block">
              <div className="h-full flex flex-col">
                <div className="relative mb-6 aspect-[16/10] overflow-hidden bg-secondary">
                  <MediaImage src={photos[index]} alt="" fill sizes="(max-width: 767px) 100vw, 390px" quality={76}
                    className="object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-105" />
                </div>
                <span className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-primary">{t(guide.tagKey)}</span>
                <h3 className="mb-3 font-display text-xl font-semibold leading-tight text-foreground transition-colors group-hover:text-primary">
                  {t(guide.titleKey)}
                </h3>
                <p className="mb-6 flex-1 text-base leading-relaxed text-muted-foreground">{t(guide.excerptKey)}</p>
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-primary">
                  {t('components.editorialSection.readMore')} <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
                </span>
              </div>
            </LocalizedLink>
          ))}
        </div>
      </div>
    </section>
  );
}
