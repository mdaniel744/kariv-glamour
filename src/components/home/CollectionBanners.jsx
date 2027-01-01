import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/lib/languageContext';
import LocalizedLink from '@/components/LocalizedLink';
import MediaImage from '@/components/shared/MediaImage';
import styles from './Showcase.module.css';

const headings = {
  de: { section: 'Kollektionen im Fokus', seiko: 'Licht auf dem Zifferblatt', discover: 'Grand Seiko entdecken', rolex: 'Sekunden im Blick', explore: 'Zur Daytona' },
  en: { section: 'Featured collections', seiko: 'Light on the dial', discover: 'Discover Grand Seiko', rolex: 'Every second counts', explore: 'Explore the Daytona' },
  cs: { section: 'Vybrané kolekce', seiko: 'Hra světla na ciferníku', discover: 'Objevit Grand Seiko', rolex: 'Každá sekunda se počítá', explore: 'Prohlédnout model Daytona' },
  fr: { section: 'Collections à la une', seiko: 'Jeux de lumière sur le cadran', discover: 'Découvrir Grand Seiko', rolex: 'Chaque seconde compte', explore: 'Découvrir la Daytona' },
  es: { section: 'Colecciones destacadas', seiko: 'La luz en la esfera', discover: 'Descubrir Grand Seiko', rolex: 'Cada segundo cuenta', explore: 'Explorar el Daytona' },
};

const banners = [
  {
    label: 'Grand Seiko', title: 'seiko', cta: 'discover',
    path: '/brands/grand-seiko', photo: '/brand-assets/grand-seiko/page/grand-seiko-story.webp',
    position: '50% 45%',
  },
  {
    label: 'Rolex Cosmograph Daytona', title: 'rolex', cta: 'explore',
    path: '/rolex/daytona', photo: '/brand-assets/rolex/rolex-daytona-guide.jpg',
    position: '50% 40%',
  },
];

export default function CollectionBanners() {
  const { locale } = useLanguage();
  const copy = headings[locale] || headings.de;
  return <section aria-label={copy.section} className={styles.promos}>
    {banners.map(banner => (
      <LocalizedLink key={banner.path} to={banner.path} className={styles.promo}>
        <MediaImage src={banner.photo} alt="" fill sizes="(max-width: 760px) 100vw, (max-width: 1280px) 50vw, 610px"
          quality={82} style={{ objectPosition: banner.position }} />
        <small>{banner.label}</small>
        <h2>{copy[banner.title]}</h2>
        <span>{copy[banner.cta]} <ArrowRight size={17} aria-hidden="true" /></span>
      </LocalizedLink>
    ))}
  </section>;
}
