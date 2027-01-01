'use server';

import { readPublicProducts } from './publicProducts.js';
import { getProductPurchasePolicy } from '../lib/purchasePolicyServer.js';
import { publicPurchasePolicy } from '../lib/purchasePolicyUi.js';

// The browser stores identifiers only. Resolve display prices, availability and
// seller policy from exactly the same public inventory used by product pages.
export async function readCartListings(ids) {
  if (!Array.isArray(ids) || ids.length > 24) throw new Error('Invalid cart request.');
  const requested = [...new Set(ids.filter(id => typeof id === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)))];
  if (!requested.length) return [];
  const products = await readPublicProducts({ id: requested });
  return Promise.all(products.map(async product => ({
    id: product.id, slug: product.slug, slug_de: product.slug_de,
    productTitle: product.productTitle, productTitle_de: product.productTitle_de,
    productTitle_en: product.productTitle_en, productTitle_cs: product.productTitle_cs,
    productTitle_fr: product.productTitle_fr, productTitle_es: product.productTitle_es,
    featuredImage: product.featuredImage, brand: product.brand, referenceNumber: product.referenceNumber,
    price: product.price, salePrice: product.salePrice, currency: product.currency,
    priceCurrency: product.priceCurrency, stockQuantity: product.stockQuantity,
    availability: product.availability, status: product.status, isPublished: product.isPublished,
    dealerId: product.dealerId, dealerName: product.dealerName,
    purchasePolicy: publicPurchasePolicy(await getProductPurchasePolicy(product)),
  })));
}
