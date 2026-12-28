export const HOME_CATEGORY_LINKS = [
  {
    key: 'mens',
    query: { gender: 'Men' },
    image: '/brand-assets/iwc-schaffhausen/page/iwc-schaffhausen-ingenieur-guide.jpg',
  },
  {
    key: 'womens',
    query: { gender: 'Women' },
    image: '/brand-assets/grand-seiko/page/grand-seiko-shunbun-guide.webp',
  },
  {
    key: 'certified',
    query: { isCertifiedPreOwned: true },
    image: '/brand-assets/rolex/buy-rolex-datejust.webp',
  },
  {
    key: 'vintage',
    query: { isVintage: true },
    image: '/brand-assets/breitling/page/breitling-buying-guide.jpg',
  },
  {
    key: 'automatic',
    query: { movementType: 'Automatic' },
    image: '/brand-assets/audemars-piguet/page/ap-royal-oak-guide.webp',
  },
  {
    key: 'gold',
    query: {
      caseMaterial: ['Yellow Gold', 'Rose Gold', 'White Gold', 'Steel and Gold', 'Steel and Rose Gold'],
    },
    image: '/brand-assets/patek-philippe/patek-philippe-grand-complications-guide.jpg',
  },
  {
    key: 'newArrivals',
    query: { isNewArrival: true },
    image: '/brand-assets/rolex/buy-rolex-gmt-master-ii-watches.jpg',
  },
  {
    key: 'underTen',
    query: { priceMax: 10000 },
    image: '/brand-assets/omega/page/omega-speedmaster-guide.jpg',
  },
];

export const HOME_MODEL_LINKS = [
  { brand: 'Rolex', model: 'Datejust', path: '/rolex/datejust', image: '/media/home/rolex-datejust.webp' },
  { brand: 'Rolex', model: 'Submariner', path: '/rolex/submariner', image: '/media/home/rolex-submariner.webp' },
  { brand: 'Rolex', model: 'Cosmograph Daytona', path: '/rolex/daytona', image: '/media/home/rolex-daytona.webp' },
  { brand: 'Omega', model: 'Speedmaster', path: '/omega/speedmaster', image: '/media/home/omega-speedmaster.webp' },
  { brand: 'Audemars Piguet', model: 'Royal Oak', path: '/audemars-piguet/royal-oak', image: '/media/home/ap-royal-oak.webp' },
  { brand: 'Patek Philippe', model: 'Nautilus', path: '/patek-philippe/nautilus', image: '/media/home/patek-nautilus.webp' },
  { brand: 'Cartier', model: 'Santos de Cartier', path: '/cartier/santos-de-cartier', image: '/media/home/cartier-santos.webp' },
  { brand: 'Tudor', model: 'Black Bay', path: '/tudor/black-bay', image: '/media/home/tudor-black-bay.webp' },
];

export function buildHomeShopHref(query) {
  const pairs = [];

  Object.entries(query).forEach(([key, rawValue]) => {
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    values.forEach((value) => {
      if (value === null || value === undefined || value === '') return;
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    });
  });

  return pairs.length ? `/shop?${pairs.join('&')}` : '/shop';
}
