'use client';

import React from 'react';
import Checkout from '@/page-content/Checkout';

export default function CheckoutPageClient({ product, destination }) {
  return <Checkout key={product.id} id={product.id} initialProduct={product} destination={destination} />;
}
