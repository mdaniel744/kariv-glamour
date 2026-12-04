import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import TAGHeuerHero from '@/components/tagheuer/TAGHeuerHero';
import TAGHeuerIntro from '@/components/tagheuer/TAGHeuerIntro';
import TAGHeuerCollectionGrid from '@/components/tagheuer/TAGHeuerCollectionGrid';
import TAGHeuerProductGrid from '@/components/tagheuer/TAGHeuerProductGrid';
import TAGHeuerSeoCards from '@/components/tagheuer/TAGHeuerSeoCards';
import TAGHeuerStoryTeaser from '@/components/tagheuer/TAGHeuerStoryTeaser';
import TAGHeuerReadMoreCarousel from '@/components/tagheuer/TAGHeuerReadMoreCarousel';
import TAGHeuerFAQ from '@/components/tagheuer/TAGHeuerFAQ';
import TAGHeuerFinalCTA from '@/components/tagheuer/TAGHeuerFinalCTA';

export default function TAGHeuerPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'TAG Heuer';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie Modelle aus Carrera, Aquaracer, Formula 1, Monaco, Connected und Link mit Chronographen, Motorsport-Heritage und Smartwatch-Features.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare models from Carrera, Aquaracer, Formula 1, Monaco, Connected, and Link with chronographs, motorsport heritage, and smartwatch features.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <TAGHeuerHero />
      <TAGHeuerCollectionGrid />
      <TAGHeuerProductGrid />
      <TAGHeuerIntro />
      <TAGHeuerSeoCards />
      <TAGHeuerStoryTeaser />
      <TAGHeuerReadMoreCarousel />
      {directory}
      <TAGHeuerFAQ />
      <TAGHeuerFinalCTA />
    </div>
  );
}
