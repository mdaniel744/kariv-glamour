'use client';

import ProductCard from '@/components/shared/ProductCard';

export default function LocalizedWatchGrid({ items }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
    {items.map(product => <ProductCard key={product.id} product={product} />)}
  </div>;
}
