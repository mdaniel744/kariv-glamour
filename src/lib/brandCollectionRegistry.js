import { ROLEX_COLLECTIONS } from './rolexData.js';
import { PATEK_COLLECTIONS } from './patekData.js';
import { OMEGA_COLLECTIONS } from './omegaData.js';
import { CARTIER_COLLECTIONS } from './cartierData.js';
import { HUBLOT_COLLECTIONS } from './hublotData.js';
import { BREITLING_COLLECTIONS } from './breitlingData.js';
import { AP_COLLECTIONS } from './audemarsPiguetData.js';
import { GS_COLLECTIONS } from './grandSeikoData.js';
import { IWC_COLLECTIONS } from './iwcData.js';
import { JLC_COLLECTIONS } from './jaegerLeCoultreData.js';
import { TH_COLLECTIONS } from './tagHeuerData.js';
import { TUDOR_BLACK_BAY_SUBFAMILIES, TUDOR_COLLECTIONS } from './tudorData.js';
import { PANERAI_COLLECTIONS } from './paneraiData.js';
import { BVLGARI_COLLECTIONS } from './bvlgariData.js';
import { GP_COLLECTIONS } from './girardPerregauxData.js';

export const BRAND_COLLECTION_GROUPS = {
  rolex: { pageKey: 'rolex', brandName: 'Rolex', brandSlug: 'rolex', pathPrefix: 'rolex', collections: ROLEX_COLLECTIONS },
  patekPhilippe: { pageKey: 'patekPhilippe', brandName: 'Patek Philippe', brandSlug: 'patek-philippe', pathPrefix: 'patek-philippe', collections: PATEK_COLLECTIONS },
  omega: { pageKey: 'omega', brandName: 'Omega', brandSlug: 'omega', pathPrefix: 'omega', collections: OMEGA_COLLECTIONS },
  cartier: { pageKey: 'cartier', brandName: 'Cartier', brandSlug: 'cartier', pathPrefix: 'cartier', collections: CARTIER_COLLECTIONS },
  hublot: { pageKey: 'hublot', brandName: 'Hublot', brandSlug: 'hublot', pathPrefix: 'hublot', collections: HUBLOT_COLLECTIONS },
  breitling: { pageKey: 'breitling', brandName: 'Breitling', brandSlug: 'breitling', pathPrefix: 'breitling', collections: BREITLING_COLLECTIONS },
  audemarsPiguet: { pageKey: 'audemarsPiguet', brandName: 'Audemars Piguet', brandSlug: 'audemars-piguet', pathPrefix: 'audemars-piguet', collections: AP_COLLECTIONS },
  grandSeiko: { pageKey: 'grandSeiko', brandName: 'Grand Seiko', brandSlug: 'grand-seiko', pathPrefix: 'grand-seiko', collections: GS_COLLECTIONS },
  iwc: { pageKey: 'iwc', brandName: 'IWC Schaffhausen', brandSlug: 'iwc-schaffhausen', pathPrefix: 'iwc-schaffhausen', collections: IWC_COLLECTIONS },
  jaegerLeCoultre: { pageKey: 'jaegerLeCoultre', brandName: 'Jaeger-LeCoultre', brandSlug: 'jaeger-lecoultre', pathPrefix: 'jaeger-lecoultre', collections: JLC_COLLECTIONS },
  tagHeuer: { pageKey: 'tagHeuer', brandName: 'TAG Heuer', brandSlug: 'tag-heuer', pathPrefix: 'tag-heuer', collections: TH_COLLECTIONS },
  tudor: { pageKey: 'tudor', brandName: 'Tudor', brandSlug: 'tudor', pathPrefix: 'tudor', collections: [...TUDOR_COLLECTIONS, ...TUDOR_BLACK_BAY_SUBFAMILIES] },
  panerai: { pageKey: 'panerai', brandName: 'Panerai', brandSlug: 'panerai', pathPrefix: 'panerai', collections: PANERAI_COLLECTIONS },
  bvlgari: { pageKey: 'bvlgari', brandName: 'Bvlgari', brandSlug: 'bvlgari', pathPrefix: 'bvlgari', collections: BVLGARI_COLLECTIONS },
  girardPerregaux: { pageKey: 'girardPerregaux', brandName: 'Girard-Perregaux', brandSlug: 'girard-perregaux', pathPrefix: 'girard-perregaux', collections: GP_COLLECTIONS },
};

export const BRAND_COLLECTION_ROUTES = Object.values(BRAND_COLLECTION_GROUPS).flatMap((group) =>
  group.collections.map((collection) => ({ ...group, collection }))
);

export function getBrandCollection(routeKey, slug) {
  const group = BRAND_COLLECTION_GROUPS[routeKey];
  if (!group) return null;
  const collection = group.collections.find((item) => item.slug === slug);
  return collection ? { ...group, collection } : null;
}

export function getBrandCollectionsByName(brandName) {
  const group = Object.values(BRAND_COLLECTION_GROUPS).find((item) => item.brandName === brandName);
  if (!group) return [];

  return group.collections.filter((collection, index, collections) => (
    collection?.name
    && collections.findIndex((item) => item.name === collection.name) === index
  ));
}

export function collectionDescription(collection, locale) {
  return collection[`description_${locale}`] || collection[`shortDescription_${locale}`] || '';
}

export function relatedCollections(route) {
  const { collection, collections } = route;
  return collections.filter((item) =>
    item.parentCollection === collection.name || item.name === collection.parentCollection
  );
}

// Use only an existing route for the watch's own brand and named family.
// Computing this on the server keeps the collection registry out of the gallery.
export function listingCollectionPath(product) {
  const group = Object.values(BRAND_COLLECTION_GROUPS).find((entry) =>
    entry.brandName === product.brand && (!product.brandSlug || entry.brandSlug === product.brandSlug));
  if (!group) return null;
  const collection = group.collections.find((entry) => product.collectionSlug
    ? entry.slug === product.collectionSlug
    : entry.name === product.collection);
  return collection ? `/${group.pathPrefix}/${collection.slug}` : null;
}
