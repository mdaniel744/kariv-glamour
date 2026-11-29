import { positivePage, SHOP_PAGE_SIZE } from './shopSearch.js';

// Default filter state
export const DEFAULT_FILTERS = {
  search: '',
  brand: [],
  model: [],
  collection: [],
  condition: [],
  gender: [],
  caseMaterial: [],
  dialColor: [],
  movementType: [],
  availability: [],
  priceMin: '',
  priceMax: '',
  yearFrom: '',
  yearTo: '',
  isNewArrival: null,
  isCertifiedPreOwned: null,
  isVintage: null
};

// Parse URL search params into filter state
export function parseFiltersFromURL(searchParams) {
  const filters = { ...DEFAULT_FILTERS };
  filters.search = searchParams.get('search') || '';
  filters.brand = searchParams.getAll('brand');
  filters.model = searchParams.getAll('model');
  filters.collection = searchParams.getAll('collection');
  filters.condition = searchParams.getAll('condition');
  filters.gender = searchParams.getAll('gender');
  filters.caseMaterial = searchParams.getAll('caseMaterial');
  filters.dialColor = searchParams.getAll('dialColor');
  filters.movementType = searchParams.getAll('movementType');
  filters.availability = searchParams.getAll('availability');
  filters.priceMin = searchParams.get('priceMin') || '';
  filters.priceMax = searchParams.get('priceMax') || '';
  filters.yearFrom = searchParams.get('yearFrom') || '';
  filters.yearTo = searchParams.get('yearTo') || '';
  filters.isNewArrival = searchParams.get('isNewArrival') === 'true' ? true : null;
  filters.isCertifiedPreOwned = searchParams.get('isCertifiedPreOwned') === 'true' ? true : null;
  filters.isVintage = searchParams.get('isVintage') === 'true' ? true : null;
  return filters;
}

export function defaultShopSort(search) {
  return String(search || '').trim() ? 'relevance' : 'newest';
}

// Serialize filter state into URL search params
export function serializeFiltersToURL(filters, page, sortBy) {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.brand.length) filters.brand.forEach(b => params.append('brand', b));
  if (filters.model.length) filters.model.forEach(m => params.append('model', m));
  if (filters.collection.length) filters.collection.forEach(c => params.append('collection', c));
  if (filters.condition.length) filters.condition.forEach(c => params.append('condition', c));
  if (filters.gender.length) filters.gender.forEach(g => params.append('gender', g));
  if (filters.caseMaterial.length) filters.caseMaterial.forEach(m => params.append('caseMaterial', m));
  if (filters.dialColor.length) filters.dialColor.forEach(c => params.append('dialColor', c));
  if (filters.movementType.length) filters.movementType.forEach(m => params.append('movementType', m));
  if (filters.availability.length) filters.availability.forEach(a => params.append('availability', a));
  if (filters.priceMin) params.set('priceMin', filters.priceMin);
  if (filters.priceMax) params.set('priceMax', filters.priceMax);
  if (filters.yearFrom) params.set('yearFrom', filters.yearFrom);
  if (filters.yearTo) params.set('yearTo', filters.yearTo);
  if (filters.isNewArrival) params.set('isNewArrival', 'true');
  if (filters.isCertifiedPreOwned) params.set('isCertifiedPreOwned', 'true');
  if (filters.isVintage) params.set('isVintage', 'true');
  if (page > 1) params.set('page', page.toString());
  if (sortBy && sortBy !== defaultShopSort(filters.search)) params.set('sort', sortBy);
  return params;
}

// Build the shared catalogue search payload from filter state.
export function buildSearchPayload(filters, page, sortBy, locale, exchangeRates) {
  const payload = {
    search: filters.search || '',
    brands: filters.brand,
    models: filters.model,
    collections: filters.collection,
    categories: [],
    conditions: filters.condition,
    availability: filters.availability,
    genders: filters.gender,
    materials: filters.caseMaterial,
    dialColors: filters.dialColor,
    movementTypes: filters.movementType,
    minPrice: filters.priceMin ? Number(filters.priceMin) : null,
    maxPrice: filters.priceMax ? Number(filters.priceMax) : null,
    yearFrom: filters.yearFrom ? Number(filters.yearFrom) : null,
    yearTo: filters.yearTo ? Number(filters.yearTo) : null,
    isNewArrival: filters.isNewArrival,
    isCertifiedPreOwned: filters.isCertifiedPreOwned,
    isVintage: filters.isVintage,
    sort: sortBy || defaultShopSort(filters.search),
    page: page,
    pageSize: SHOP_PAGE_SIZE,
    locale,
    exchangeRates,
  };
  return payload;
}

// Next's searchParams object uses arrays for repeated filters. Keep every value.
export function parseShopRequest(query = {}) {
  const params = new URLSearchParams(query instanceof URLSearchParams ? query : undefined);
  if (!(query instanceof URLSearchParams)) {
    for (const [key, value] of Object.entries(query)) {
      for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
    }
  }
  const filters = parseFiltersFromURL(params);
  const rawPage = params.get('page');
  const page = positivePage(rawPage);
  const validPage = rawPage === null || (params.getAll('page').length === 1
    && /^\d+$/.test(rawPage) && Number.isSafeInteger(Number(rawPage)) && Number(rawPage) > 0);
  const sort = params.get('sort') || defaultShopSort(filters.search);
  const canonicalParams = serializeFiltersToURL(filters, page, sort);
  const filtered = [...canonicalParams.keys()].some((key) => key !== 'page');

  return { filters, page, sort, validPage, filtered, search: canonicalParams.toString() };
}

export function shopPath(search) {
  return search ? `/shop?${search}` : '/shop';
}
