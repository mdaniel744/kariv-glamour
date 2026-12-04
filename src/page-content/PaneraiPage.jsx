import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import PaneraiHero from '@/components/panerai/PaneraiHero';
import PaneraiIntro from '@/components/panerai/PaneraiIntro';
import PaneraiCollectionGrid from '@/components/panerai/PaneraiCollectionGrid';
import PaneraiProductGrid from '@/components/panerai/PaneraiProductGrid';
import PaneraiSeoCards from '@/components/panerai/PaneraiSeoCards';
import PaneraiStoryTeaser from '@/components/panerai/PaneraiStoryTeaser';
import PaneraiReadMoreCarousel from '@/components/panerai/PaneraiReadMoreCarousel';
import PaneraiFAQ from '@/components/panerai/PaneraiFAQ';
import PaneraiFinalCTA from '@/components/panerai/PaneraiFinalCTA';

export default function PaneraiPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'Panerai';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie Modelle aus Luminor, Luminor Marina, Radiomir, Submersible und Luminor Due mit markantem Design, Cushion-Gehäusen und Taucher-Heritage.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare models from Luminor, Luminor Marina, Radiomir, Submersible, and Luminor Due with bold design, cushion cases, and diving heritage.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <PaneraiHero />
      <PaneraiCollectionGrid />
      <PaneraiProductGrid />
      <PaneraiIntro />
      <PaneraiSeoCards />
      <PaneraiStoryTeaser />
      <PaneraiReadMoreCarousel />
      {directory}
      <PaneraiFAQ />
      <PaneraiFinalCTA />
    </div>
  );
}
