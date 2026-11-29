'use client';

import React from 'react';
import Shop from '@/page-content/Shop';

export default function ShopPageClient({ initialResults, initialSearch }) {
  return <Shop initialResults={initialResults} initialSearch={initialSearch} />;
}
