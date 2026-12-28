'use client';

import React from 'react';
import { useTranslation } from 'react-i18next';
import CollectionBanners from '@/components/home/CollectionBanners';
import HeroSection from '@/components/home/HeroSection';
import BrandMarquee from '@/components/home/BrandMarquee';
import FeaturedProducts from '@/components/home/FeaturedProducts';
import CategoryGrid from '@/components/home/CategoryGrid';
import PopularModels from '@/components/home/PopularModels';
import EditorialSection from '@/components/home/EditorialSection';
import EditorialHero from '@/components/home/EditorialHero';
import TrustBar from '@/components/shared/TrustBar';

export default function HomePageClient({ featured, newArrivals, certifiedPreOwned, brands }) {
  const { t } = useTranslation();

  return (
    <div className="-mt-[10px] md:-mt-[5px]">
      <HeroSection />
      <BrandMarquee initialBrands={brands} />
      <CollectionBanners />
      <FeaturedProducts
        index="01"
        title={t('components.featuredProducts.section01.title')}
        subtitle={t('components.featuredProducts.section01.subtitle')}
        filter={{ isFeatured: true }}
        initialProducts={featured}
        linkTo="/shop"
        limit={4}
      />
      <CategoryGrid />
      <FeaturedProducts
        index="02"
        title={t('components.featuredProducts.section02.title')}
        subtitle={t('components.featuredProducts.section02.subtitle')}
        filter={{ isNewArrival: true }}
        initialProducts={newArrivals}
        linkTo="/shop?isNewArrival=true"
        limit={4}
      />
      <PopularModels />
      <EditorialHero />
      <FeaturedProducts
        index="03"
        title={t('components.featuredProducts.section03.title')}
        subtitle={t('components.featuredProducts.section03.subtitle')}
        filter={{ isCertifiedPreOwned: true }}
        initialProducts={certifiedPreOwned}
        linkTo="/shop?isCertifiedPreOwned=true"
        limit={4}
      />
      <EditorialSection />
      <TrustBar />
    </div>
  );
}
