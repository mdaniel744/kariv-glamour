import React from 'react';
import { useLocalizedField } from '@/lib/localize';
import { useSEO } from '@/hooks/useSEO';
import JLCHero from '@/components/jaegerlecoultre/JLCHero';
import JLCIntro from '@/components/jaegerlecoultre/JLCIntro';
import JLCCollectionGrid from '@/components/jaegerlecoultre/JLCCollectionGrid';
import JLCProductGrid from '@/components/jaegerlecoultre/JLCProductGrid';
import JLCSeoCards from '@/components/jaegerlecoultre/JLCSeoCards';
import JLCStoryTeaser from '@/components/jaegerlecoultre/JLCStoryTeaser';
import JLCReadMoreCarousel from '@/components/jaegerlecoultre/JLCReadMoreCarousel';
import JLCFAQ from '@/components/jaegerlecoultre/JLCFAQ';
import JLCFinalCTA from '@/components/jaegerlecoultre/JLCFinalCTA';

export default function JaegerLeCoultrePage({ directory }) {
  const { localize } = useLocalizedField();
  const BRAND = 'Jaeger-LeCoultre';
  useSEO({
    title: localize({ title_de: `${BRAND} Uhr | ${BRAND} Uhren & Kollektionen | Kariv Glamour`, title_en: `${BRAND} Watch | ${BRAND} Watches & Collections | Kariv Glamour` }, 'title'),
    description: localize({ description_de: `Entdecken Sie ${BRAND} Uhren bei Kariv Glamour. Vergleichen Sie JLC Modelle wie Reverso, Master Ultra Thin, Master Control, Polaris, Rendez-Vous und Duometre mit transparenter Produktinformation.`, description_en: `Discover ${BRAND} watches at Kariv Glamour. Compare JLC models like Reverso, Master Ultra Thin, Master Control, Polaris, Rendez-Vous, and Duometre with transparent product information.` }, 'description'),
  });

  return (
    <div className="bg-background">
      <JLCHero />
      <JLCCollectionGrid />
      <JLCProductGrid />
      <JLCIntro />
      <JLCSeoCards />
      <JLCStoryTeaser />
      <JLCReadMoreCarousel />
      {directory}
      <JLCFAQ />
      <JLCFinalCTA />
    </div>
  );
}
