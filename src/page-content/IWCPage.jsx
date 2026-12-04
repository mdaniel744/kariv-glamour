import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import IWCHero from '@/components/iwc/IWCHero';
import IWCIntro from '@/components/iwc/IWCIntro';
import IWCCollectionGrid from '@/components/iwc/IWCCollectionGrid';
import IWCProductGrid from '@/components/iwc/IWCProductGrid';
import IWCSeoCards from '@/components/iwc/IWCSeoCards';
import IWCStoryTeaser from '@/components/iwc/IWCStoryTeaser';
import IWCReadMoreCarousel from '@/components/iwc/IWCReadMoreCarousel';
import IWCFAQ from '@/components/iwc/IWCFAQ';
import IWCFinalCTA from '@/components/iwc/IWCFinalCTA';

export default function IWCPage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'IWC Schaffhausen';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie IWC Modelle aus Pilot\u2019s Watches, Portugieser, Portofino, Ingenieur und Aquatimer mit transparenter Produktinformation.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare IWC models from Pilot\u2019s Watches, Portugieser, Portofino, Ingenieur, and Aquatimer with transparent product information.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <IWCHero />
      <IWCCollectionGrid />
      <IWCProductGrid />
      <IWCIntro />
      <IWCSeoCards />
      <IWCStoryTeaser />
      <IWCReadMoreCarousel />
      {directory}
      <IWCFAQ />
      <IWCFinalCTA />
    </div>
  );
}
