import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import GirardPerregauxHero from '@/components/girardperregaux/GirardPerregauxHero';
import GirardPerregauxIntro from '@/components/girardperregaux/GirardPerregauxIntro';
import GirardPerregauxCollectionGrid from '@/components/girardperregaux/GirardPerregauxCollectionGrid';
import GirardPerregauxProductGrid from '@/components/girardperregaux/GirardPerregauxProductGrid';
import GirardPerregauxSeoCards from '@/components/girardperregaux/GirardPerregauxSeoCards';
import GirardPerregauxStoryTeaser from '@/components/girardperregaux/GirardPerregauxStoryTeaser';
import GirardPerregauxReadMoreCarousel from '@/components/girardperregaux/GirardPerregauxReadMoreCarousel';
import GirardPerregauxFAQ from '@/components/girardperregaux/GirardPerregauxFAQ';
import GirardPerregauxFinalCTA from '@/components/girardperregaux/GirardPerregauxFinalCTA';

export default function GirardPerregauxPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'Girard-Perregaux';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie Modelle aus Laureato, 1966, Vintage 1945, Bridges und Cat\'s Eye mit Schweizer Haute Horlogerie und sichtbarer Mechanik.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare models from Laureato, 1966, Vintage 1945, Bridges, and Cat\'s Eye with Swiss haute horlogerie and visible mechanics.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <GirardPerregauxHero />
      <GirardPerregauxCollectionGrid />
      <GirardPerregauxProductGrid />
      <GirardPerregauxIntro />
      <GirardPerregauxSeoCards />
      <GirardPerregauxStoryTeaser />
      <GirardPerregauxReadMoreCarousel />
      {directory}
      <GirardPerregauxFAQ />
      <GirardPerregauxFinalCTA />
    </div>
  );
}
