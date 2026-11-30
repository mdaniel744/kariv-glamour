'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { readPublicCollectionCards } from '@/actions/publicCollectionCards';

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

export default function BrandCollectionPageClient({ pageKey, slug, locale, initialProducts }) {
  const [recoveredProducts, setRecoveredProducts] = useState(null);
  const retry = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  // The route keys this component by URL. Retry only a failed server read, and
  // share the pending request if React runs this effect again before it settles.
  useEffect(() => {
    if (initialProducts != null) return;
    let current = true;
    retry.current ??= readPublicCollectionCards(pageKey, slug, locale).catch((error) => {
      console.error('Unable to retry collection cards:', error);
      return [];
    });
    retry.current.then((products) => {
      if (current) setRecoveredProducts(products);
    });
    return () => { current = false; };
  }, [initialProducts, pageKey, slug, locale]);

  const Page = COLLECTION_PAGES[pageKey];
  const products = initialProducts ?? recoveredProducts;
  return Page ? <Page slug={slug} products={products ?? []} loading={products == null} /> : null;
}
