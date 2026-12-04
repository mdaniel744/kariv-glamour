import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import APHero from '@/components/audemarspiguet/APHero';
import APIntro from '@/components/audemarspiguet/APIntro';
import APCollectionGrid from '@/components/audemarspiguet/APCollectionGrid';
import APProductGrid from '@/components/audemarspiguet/APProductGrid';
import APSeoCards from '@/components/audemarspiguet/APSeoCards';
import APStoryTeaser from '@/components/audemarspiguet/APStoryTeaser';
import APReadMoreCarousel from '@/components/audemarspiguet/APReadMoreCarousel';
import APFAQ from '@/components/audemarspiguet/APFAQ';
import APFinalCTA from '@/components/audemarspiguet/APFinalCTA';

export default function AudemarsPiguetPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'Audemars Piguet';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie AP Modelle wie Royal Oak, Royal Oak Offshore, Royal Oak Concept und Code 11.59 mit transparenter Produktinformation.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare AP models like Royal Oak, Royal Oak Offshore, Royal Oak Concept, and Code 11.59 with transparent product information.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <APHero />
      <APCollectionGrid />
      <APProductGrid />
      <APIntro />
      <APSeoCards />
      <APStoryTeaser />
      <APReadMoreCarousel />
      {directory}
      <APFAQ />
      <APFinalCTA />
    </div>
  );
}
