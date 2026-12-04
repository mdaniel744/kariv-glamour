import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import BreitlingHero from '@/components/breitling/BreitlingHero';
import BreitlingIntro from '@/components/breitling/BreitlingIntro';
import BreitlingCollectionGrid from '@/components/breitling/BreitlingCollectionGrid';
import BreitlingProductGrid from '@/components/breitling/BreitlingProductGrid';
import BreitlingSeoCards from '@/components/breitling/BreitlingSeoCards';
import BreitlingStoryTeaser from '@/components/breitling/BreitlingStoryTeaser';
import BreitlingReadMoreCarousel from '@/components/breitling/BreitlingReadMoreCarousel';
import BreitlingFAQ from '@/components/breitling/BreitlingFAQ';
import BreitlingFinalCTA from '@/components/breitling/BreitlingFinalCTA';

export default function BreitlingPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'Breitling';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie ${BRAND} Modelle wie Navitimer, Chronomat, Superocean, Avenger, Premier und Professional mit transparenter Produktinformation.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare ${BRAND} models like Navitimer, Chronomat, Superocean, Avenger, Premier, and Professional with transparent product information.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <BreitlingHero />
      <BreitlingCollectionGrid />
      <BreitlingProductGrid />
      <BreitlingIntro />
      <BreitlingSeoCards />
      <BreitlingStoryTeaser />
      <BreitlingReadMoreCarousel />
      {directory}
      <BreitlingFAQ />
      <BreitlingFinalCTA />
    </div>
  );
}
