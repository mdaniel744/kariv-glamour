import 'server-only';
import { cache } from 'react';
import { hasCurrentOffer } from './contentIndexing.js';
import { selectCommercialPage } from './commercialDiscovery.js';
import { Products, isCatalogDatabaseConfigured } from './supabaseData.js';
import { productSlug } from './slug.js';
import { withReviewedCardTitle } from './listingEditorial.js';
import { localizedField } from './seo.js';
import { matchesBrandIdentity } from './seoProductIdentity.js';
import { selectCollectionPageProducts } from './collectionPageProducts.js';

export const loadCollectionPageProducts = cache(async (route, locale) => {
  try {
    if (!isCatalogDatabaseConfigured) throw new Error('Catalogue unavailable');
    return await selectCollectionPageProducts(Products, route, locale, hasCurrentOffer);
  } catch (error) {
    console.error('Unable to load collection page products:', error?.message || error);
    return { cards: null, links: [] };
  }
});

export const loadCommercialPage = cache(async (route, locale) => {
  if (route.pageData.isGuide) return { destination: null, hasOffers: null, links: [] };
  try {
    if (!isCatalogDatabaseConfigured) throw new Error('Catalogue unavailable');
    const { products, destination } = await selectCommercialPage(Products, route);
    const links = products.filter(product => matchesBrandIdentity(product, route.brandName)).slice(0, 4)
      .map(product => ({
        slug: productSlug(product),
        title: withReviewedCardTitle(product, locale).reviewedCardTitle?.[locale] || localizedField(product, 'productTitle', locale),
        reference: product.referenceNumber,
        diameter: product.caseDiameter,
        year: product.yearOfProduction,
        box: product.boxIncluded,
        papers: product.papersIncluded,
      })).filter(product => product.slug && product.title);
    return { destination, hasOffers: products.length > 0, links };
  } catch (error) {
    console.error('Unable to load purchasing selection:', error?.message || error);
    return { destination: null, hasOffers: null, links: [] };
  }
});
