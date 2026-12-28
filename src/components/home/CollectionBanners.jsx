import React from 'react';
import { ArrowRight } from 'lucide-react';
import LocalizedLink from '@/components/LocalizedLink';
import MediaImage from '@/components/shared/MediaImage';
import styles from './Showcase.module.css';

const banners = [
  {
    label: 'Grand Seiko', title: 'Licht auf dem Zifferblatt', cta: 'Grand Seiko entdecken',
    path: '/brands/grand-seiko', photo: '/brand-assets/grand-seiko/page/grand-seiko-story.webp',
    position: '50% 45%',
  },
  {
    label: 'Rolex Cosmograph Daytona', title: 'Sekunden im Blick', cta: 'Zur Daytona',
    path: '/rolex/daytona', photo: '/brand-assets/rolex/rolex-daytona-guide.jpg',
    position: '50% 40%',
  },
];

export default function CollectionBanners() {
  return <section aria-label="Kollektionen im Fokus" className={styles.promos}>
    {banners.map(banner => (
      <LocalizedLink key={banner.path} to={banner.path} className={styles.promo}>
        <MediaImage src={banner.photo} alt="" fill sizes="(max-width: 760px) 100vw, (max-width: 1280px) 50vw, 610px"
          quality={82} style={{ objectPosition: banner.position }} />
        <small>{banner.label}</small>
        <h2>{banner.title}</h2>
        <span>{banner.cta} <ArrowRight size={17} aria-hidden="true" /></span>
      </LocalizedLink>
    ))}
  </section>;
}
