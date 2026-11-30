'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { readPublicCollectionInventory } from '@/actions/publicCollectionCards';

const COLLECTION_PAGES = {
  rolex: dynamic(() => import('@/page-content/RolexCollectionPage')),
  patekPhilippe: dynamic(() => import('@/page-content/PatekPhilippeCollectionPage')),
  omega: dynamic(() => import('@/page-content/OmegaCollectionPage')),
  cartier: dynamic(() => import('@/page-content/CartierCollectionPage')),
  hublot: dynamic(() => import('@/page-content/HublotCollectionPage')),
  breitling: dynamic(() => import('@/page-content/BreitlingCollectionPage')),
  audemarsPiguet: dynamic(() => import('@/page-content/AudemarsPiguetCollectionPage')),
  grandSeiko: dynamic(() => import('@/page-content/GrandSeikoCollectionPage')),
  iwc: dynamic(() => import('@/page-content/IWCCollectionPage')),
  jaegerLeCoultre: dynamic(() => import('@/page-content/JaegerLeCoultreCollectionPage')),
  tagHeuer: dynamic(() => import('@/page-content/TAGHeuerCollectionPage')),
  tudor: dynamic(() => import('@/page-content/TudorCollectionPage')),
  panerai: dynamic(() => import('@/page-content/PaneraiCollectionPage')),
  bvlgari: dynamic(() => import('@/page-content/BvlgariCollectionPage')),
  girardPerregaux: dynamic(() => import('@/page-content/GirardPerregauxCollectionPage')),
};

const MORE_LISTINGS = { en: 'More watches in this collection', de: 'Weitere Uhren dieser Kollektion', cs: 'Další hodinky v této kolekci' };

export default function BrandCollectionPageClient({ pageKey, slug, locale, initialInventory }) {
  const [recoveredInventory, setRecoveredInventory] = useState(null);
  const retry = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  // The route keys this component by URL. Retry only a failed server read, and
  // share the pending request if React runs this effect again before it settles.
  useEffect(() => {
    if (initialInventory?.cards != null) return;
    let current = true;
    retry.current ??= readPublicCollectionInventory(pageKey, slug, locale).catch((error) => {
      console.error('Unable to retry collection cards:', error);
      return { cards: [], links: [] };
    });
    retry.current.then((inventory) => {
      if (current) setRecoveredInventory(inventory);
    });
    return () => { current = false; };
  }, [initialInventory, pageKey, slug, locale]);

  const Page = COLLECTION_PAGES[pageKey];
  if (!Page) return null;
  const inventory = initialInventory?.cards != null ? initialInventory : recoveredInventory;
  const cards = inventory?.cards ?? [];
  const links = inventory?.links ?? [];
  return <Page slug={slug} products={cards} total={cards.length + links.length} loading={!inventory}>
    {links.length > 0 && <details className="mt-8 border-t border-border pt-4">
      <summary className="cursor-pointer py-2 text-sm font-semibold text-primary">{MORE_LISTINGS[locale]} ({links.length})</summary>
      <ul className="mt-3 grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
        {links.map(({ slug: productSlug, title }) => <li key={productSlug}>
          <Link prefetch={false} href={`/${locale}/product/${productSlug}`} className="text-primary underline underline-offset-4">{title}</Link>
        </li>)}
      </ul>
    </details>}
  </Page>;
}
