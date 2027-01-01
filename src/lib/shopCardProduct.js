import { productSlug } from './slug.js';
import { getProductPricing } from './productMerchant.js';

export function selectHomeCards(products, limit = 4) {
  // The public catalog has already resolved dealer approval and slug collisions.
  // Apply price and route checks before taking the first featured watches.
  const eligible = products.filter(product => {
    if (!product.isPublished || !productSlug(product) || !product.currency) return false;
    const pricing = getProductPricing(product);
    return pricing.price != null && pricing.currency != null;
  });
  // Show one eligible watch per brand before filling spare places in catalogue order.
  const brands = new Set();
  const first = [];
  const rest = [];
  for (const product of eligible) {
    const key = String(product.brand || product.brandName || '').trim().toLowerCase();
    if (brands.has(key)) rest.push(product);
    else {
      brands.add(key);
      first.push(product);
    }
  }
  return first.concat(rest).slice(0, limit);
}

// The initial shop cards are server-rendered for crawlers. Send only fields
// those cards (including the image gallery and wishlist action) need; full
// catalogue records can carry long descriptions and inflate the HTML heavily.
export function shopCardProduct(product) {
  return {
    id: product.id,
    slug: productSlug(product),
    productTitle: product.productTitle,
    productTitle_en: product.productTitle_en,
    productTitle_de: product.productTitle_de,
    productTitle_cs: product.productTitle_cs,
    productTitle_fr: product.productTitle_fr,
    productTitle_es: product.productTitle_es,
    reviewedCardTitle: product.reviewedCardTitle,
    brand: product.brand,
    featuredImage: product.featuredImage,
    productImages: product.productImages,
    images: product.images,
    price: product.price,
    salePrice: product.salePrice,
    currency: product.currency,
    isNewArrival: product.isNewArrival,
    stockQuantity: product.stockQuantity,
    availability: product.availability,
    condition: product.condition,
    merchantCondition: product.merchantCondition,
    yearOfProduction: product.yearOfProduction,
    authenticationStatus: product.authenticationStatus,
  };
}
