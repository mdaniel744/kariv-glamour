'use client';

import React from 'react';
import { useTranslation } from 'react-i18next';
import LocalizedLink from '@/components/LocalizedLink';
import ProductCard from '@/components/shared/ProductCard';
import { useAttributeLabel } from '@/hooks/useAttributeLabel';

const factLabels = {
  dialColor: 'pages.productDetail.specs.dialColor',
  boxIncluded: 'pages.productDetail.box',
  papersIncluded: 'pages.productDetail.papers',
};

export default function RelatedProducts({ product, products = [] }) {
  const { t } = useTranslation();
  const attributeLabel = useAttributeLabel();
  if (!products.length) return null;
  return (
    <div className="border-t border-border py-16 md:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="font-display text-2xl text-foreground font-light">{t('pages.productDetail.moreFrom')} {product.brand}</h2>
          {product.brandSlug && (
            <LocalizedLink to={`/brands/${encodeURIComponent(product.brandSlug)}`} className="text-[11px] tracking-[0.15em] uppercase text-primary hover:text-foreground transition-colors">
              {t('pages.productDetail.viewAll')} {product.brand} →
            </LocalizedLink>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
          {products.map((item) => (
            <div key={item.id} className="min-w-0">
              <div><ProductCard product={item} /></div>
              {item.comparisonFacts?.length > 0 && (
                <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {item.comparisonFacts.map(({ key, value }) => (
                    <div key={key} className="flex flex-wrap gap-x-2">
                      <dt>{t(factLabels[key])}</dt>
                      <dd className="text-foreground">{typeof value === 'boolean' ? t(value ? 'yes' : 'no') : attributeLabel(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
