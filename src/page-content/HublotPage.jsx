import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import HublotHero from '@/components/hublot/HublotHero';
import HublotIntro from '@/components/hublot/HublotIntro';
import HublotCollectionGrid from '@/components/hublot/HublotCollectionGrid';
import HublotProductGrid from '@/components/hublot/HublotProductGrid';
import HublotSeoCards from '@/components/hublot/HublotSeoCards';
import HublotStoryTeaser from '@/components/hublot/HublotStoryTeaser';
import HublotReadMoreCarousel from '@/components/hublot/HublotReadMoreCarousel';
import HublotFAQ from '@/components/hublot/HublotFAQ';
import HublotFinalCTA from '@/components/hublot/HublotFinalCTA';

export default function HublotPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'Hublot';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie ${BRAND} Modelle wie Big Bang, Big Bang Unico, Classic Fusion, Spirit of Big Bang und Square Bang mit transparenter Produktinformation.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare ${BRAND} models like Big Bang, Big Bang Unico, Classic Fusion, Spirit of Big Bang, and Square Bang with transparent product information.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <HublotHero />
      <HublotCollectionGrid />
      <HublotProductGrid />
      <HublotIntro />
      <HublotSeoCards />
      <HublotStoryTeaser />
      <HublotReadMoreCarousel />
      {directory}
      <HublotFAQ />
      <HublotFinalCTA />
    </div>
  );
}
