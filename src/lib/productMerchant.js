import { dealerProfileUrl, localizedField } from './seo.js';
import { stripHtmlToText } from './sanitize.js';
import { convertPricing } from './currencyConversion.js';
import { getProductCondition, listingConditionLabel } from './productCondition.js';
import { getKarivMerchantIdentifiers } from './kariv-watch-identifiers.js';
import { getShippingTerms } from './shipping.js';

export { getProductCondition };

const SCHEMA = 'https://schema.org/';
const CURRENCIES = typeof Intl.supportedValuesOf === 'function' ? new Set(Intl.supportedValuesOf('currency')) : null;
const ENTITIES = {
  amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', copy: '©', reg: '®', trade: '™',
  ndash: '–', mdash: '—', hellip: '…', bull: '•', euro: '€', pound: '£', yen: '¥',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  eacute: 'é', Eacute: 'É', egrave: 'è', agrave: 'à', acirc: 'â', ocirc: 'ô', ccedil: 'ç',
};

export function merchantPlainText(value) {
  const withoutHiddenContent = String(value || '').replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  return stripHtmlToText(withoutHiddenContent).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (entity, name) => {
    if (!name.startsWith('#')) return ENTITIES[name] ?? entity;
    const codePoint = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return codePoint > 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
      ? String.fromCodePoint(codePoint) : '';
  }).replace(/\s+/g, ' ').trim();
}

// Products are authored in English. Optional German/Czech copy must never
// fall back to English ahead of another field translated into that language.
export function productLocalizedText(product, field, locale) {
  const translated = merchantPlainText(product?.[`${field}_${locale}`]);
  return translated || (locale === 'en' ? merchantPlainText(product?.[field]) : '');
}

const LISTING_LABELS = {
  fr: {
    reference: 'réf.', sku: 'Référence vendeur', year: year => `Année de fabrication : ${year}`,
    diameter: size => `Le boîtier mesure ${size} de diamètre`,
    condition: grade => `État indiqué par le vendeur : ${grade}`,
  },
  es: {
    reference: 'ref.', sku: 'Código del vendedor', year: year => `Año de fabricación: ${year}`,
    diameter: size => `La caja mide ${size} de diámetro`,
    condition: grade => `Estado indicado por el vendedor: ${grade}`,
  },
  en: {
    reference: 'ref.', sku: 'Listing SKU', year: year => `Year of production ${year}`,
    diameter: size => `The case measures ${size} across`,
    condition: grade => `The seller describes its condition as “${grade}”`,
  },
  de: {
    reference: 'Ref.', sku: 'Artikelnummer', year: year => `Baujahr ${year}`,
    diameter: size => `Das Gehäuse misst ${size} im Durchmesser`,
    condition: grade => `Der Verkäufer gibt den Zustand mit „${grade}“ an`,
  },
  cs: {
    reference: 'ref.', sku: 'Kód nabídky', year: year => `Rok výroby ${year}`,
    diameter: size => `Pouzdro má průměr ${size}`,
    condition: grade => `Prodejce uvádí stav „${grade}“`,
  },
};

const INCLUDED = {
  fr: {
    both: 'Le coffret et les papiers sont inclus', neither: 'La montre est vendue sans coffret ni papiers',
    box: 'Le coffret est inclus', papers: 'Les papiers sont inclus',
    noBox: 'La montre est vendue sans coffret', noPapers: 'La montre est vendue sans papiers',
  },
  es: {
    both: 'Incluye estuche y documentación', neither: 'El reloj se vende sin estuche ni documentación',
    box: 'Incluye estuche', papers: 'Incluye documentación',
    noBox: 'Se vende sin estuche', noPapers: 'Se vende sin documentación',
  },
  en: {
    both: 'The listing includes a box and papers', neither: 'The watch is offered without a box or papers',
    box: 'The listing includes a box', papers: 'The listing includes papers',
    noBox: 'The watch is offered without a box', noPapers: 'The watch is offered without papers',
  },
  de: {
    both: 'Zum Lieferumfang gehören Box und Papiere', neither: 'Die Uhr wird ohne Box und Papiere angeboten',
    box: 'Eine Box gehört zum Lieferumfang', papers: 'Papiere gehören zum Lieferumfang',
    noBox: 'Die Uhr wird ohne Box angeboten', noPapers: 'Die Uhr wird ohne Papiere angeboten',
  },
  cs: {
    both: 'Součástí nabídky jsou krabička i doklady', neither: 'Hodinky se nabízejí bez krabičky a dokladů',
    box: 'Součástí nabídky je krabička', papers: 'Součástí nabídky jsou doklady',
    noBox: 'Hodinky se nabízejí bez krabičky', noPapers: 'Hodinky se nabízejí bez dokladů',
  },
};

const CONDITIONS = {
  new: ['new', 'neu', 'nové'], unworn: ['unworn', 'ungetragen', 'nenošené'],
  excellent: ['excellent', 'ausgezeichnet', 'výborný'], 'very good': ['very good', 'sehr gut', 'velmi dobrý'],
  good: ['good', 'gut', 'dobrý'], used: ['used', 'gebraucht', 'použité'],
  'pre-owned': ['pre-owned', 'gebraucht', 'použité'], refurbished: ['refurbished', 'überholt', 'repasované'],
};
const LANGUAGE_POSITION = { en: 0, de: 1, cs: 2 };

function containsListingValue(name, value) {
  const words = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return Boolean(value) && ` ${words(name)} `.includes(` ${words(value)} `);
}

function listingName(product, locale) {
  const title = productLocalizedText(product, 'productTitle', locale);
  if (title) return title;
  const brand = knownIdentifier(product?.brand);
  const model = knownIdentifier(product?.model);
  if (brand && model) return containsListingValue(model, brand) ? model : `${brand} ${model}`;
  return '';
}

function listingDetails(product, locale) {
  const name = listingName(product, locale);
  const labels = LISTING_LABELS[locale];
  if (!name || !labels) return { title: name, summary: '' };
  const reference = knownIdentifier(product?.referenceNumber);
  const sku = knownIdentifier(product?.sku);
  const yearValue = String(product?.yearOfProduction ?? '').trim();
  const year = /^(?:1[5-9]|20)\d{2}$/.test(yearValue) ? yearValue : '';
  const measurement = /^(\d{1,3}(?:[.,]\d{1,2})?)\s*mm$/i.exec(String(product?.caseDiameter ?? '').trim());
  const diameter = measurement && Number(measurement[1].replace(',', '.')) > 0
    ? `${measurement[1].replace(/[.,]/, locale === 'en' ? '.' : ',')} mm` : '';
  const condition = ['fr', 'es'].includes(locale) ? listingConditionLabel(product, locale) : CONDITIONS[String(product?.condition || '').trim().toLowerCase()]?.[LANGUAGE_POSITION[locale]];
  const titleHasReference = containsListingValue(name, reference);
  const title = [name];
  if (reference && !titleHasReference) title.push(`${labels.reference} ${reference}`);
  if (year && !containsListingValue(name, year)) title.push(year);
  if (title.length === 1 && diameter && !containsListingValue(name, diameter)) title.push(diameter);
  // Multiple dealers can list the same reference and production year. A short
  // public stock code distinguishes individual examples without exposing a row ID.
  const distinctSku = sku && sku.toLowerCase() !== reference?.toLowerCase();
  if (distinctSku && /^[\p{L}\d][\p{L}\d._/-]{1,23}$/u.test(sku) && !containsListingValue(name, sku)) title.push(sku);
  const facts = [];
  if (year) facts.push(labels.year(year));
  if (diameter) facts.push(labels.diameter(diameter));
  if (condition) facts.push(labels.condition(condition));
  const included = INCLUDED[locale];
  if (product.boxIncluded === true && product.papersIncluded === true) facts.push(included.both);
  else if (product.boxIncluded === false && product.papersIncluded === false) facts.push(included.neither);
  else {
    if (typeof product.boxIncluded === 'boolean') facts.push(product.boxIncluded ? included.box : included.noBox);
    if (typeof product.papersIncluded === 'boolean') facts.push(product.papersIncluded ? included.papers : included.noPapers);
  }
  if (distinctSku) facts.push(`${labels.sku} ${sku}`);
  const identity = reference && !titleHasReference ? `${name}, ${labels.reference} ${reference}` : name;
  // A second copy of the headline alone adds no information to the page.
  const summary = facts.length || (reference && !titleHasReference)
    ? [identity.replace(/[.!?]$/, ''), ...facts].join('. ') + '.' : '';
  return { title: title.join(' · '), summary };
}

export function productListingFacts(product, locale) {
  return listingDetails(product, locale).summary;
}

export function productMetaTitle(product, locale) {
  return productLocalizedText(product, 'metaTitle', locale) || listingDetails(product, locale).title
    || (locale === 'de' || locale === 'en' ? merchantPlainText(localizedField(product, 'productTitle', locale)) : '');
}

export function productMetaDescription(product, locale, maxLength = 320) {
  const text = productLocalizedText(product, 'metaDescription', locale)
    || productLocalizedText(product, 'shortDescription', locale)
    || productLocalizedText(product, 'productDescription', locale)
    || productListingFacts(product, locale);
  if (text.length <= maxLength) return text;
  const excerpt = text.slice(0, maxLength - 1);
  const wordEnd = excerpt.lastIndexOf(' ');
  return `${(wordEnd > 0 ? excerpt.slice(0, wordEnd) : excerpt).trimEnd()}…`;
}

export function hasCzechProductCopy(product = {}) {
  const body = merchantPlainText(product.productDescription_cs) || merchantPlainText(product.reviewedSellerDescription?.cs);
  return Boolean(merchantPlainText(product.productTitle_cs) && body);
}

function positiveAmount(value) {
  if (value == null || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function getProductPricing(product = {}, options = {}) {
  const regularPrice = positiveAmount(product.price);
  const proposedSale = positiveAmount(product.salePrice);
  const salePrice = regularPrice != null && proposedSale != null && proposedSale < regularPrice ? proposedSale : null;
  const recordedCurrency = String(product.currency || '').trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(recordedCurrency) && (!CURRENCIES || CURRENCIES.has(recordedCurrency))
    ? recordedCurrency : null;
  return convertPricing({ price: salePrice ?? regularPrice, regularPrice, salePrice, currency }, options);
}

export function getProductAvailability(product = {}) {
  const state = String(product.availability || '').trim().toLowerCase();
  const quantity = product.stockQuantity == null || product.stockQuantity === '' ? null : Number(product.stockQuantity);
  const inStock = product.isPublished === true && state === 'in stock' && Number.isFinite(quantity) && quantity > 0;
  return {
    inStock,
    schema: `${SCHEMA}${inStock ? 'InStock' : 'OutOfStock'}`,
    labelKey: inStock ? 'inStock' : state === 'reserved' ? 'reserved' : state === 'coming soon' ? 'comingSoon' :
      state === 'sold' ? 'sold' : 'currentlyUnavailable',
  };
}

// A positive inventory count alone does not mean a customer can place an
// order. Use the same seller, payment and stock checks for the UI and JSON-LD.
// Only an immediately orderable watch belongs in an Offer.
export function canOrderWatch(product, policy = product?.purchasePolicy) {
  return ['escrow', 'invoice_order'].includes(policy?.purchaseRoute) && eligibleListing(product, policy);
}

export function canRequestWatch(product, policy = product?.purchasePolicy) {
  return policy?.purchaseRoute === 'availability_request' && eligibleListing(product, policy);
}

function eligibleListing(product, policy) {
  if (!product?.dealerId || policy?.dealerId !== product.dealerId ||
      policy.sellerApproved !== true) return false;
  const source = getProductPricing(product);
  return getProductAvailability(product).inStock && source.currency === 'EUR' &&
    source.price != null && Math.round(source.price * 100) > 0;
}

function knownIdentifier(value) {
  const identifier = typeof value === 'string' ? value.trim() : '';
  return identifier && !/[<>\u0000-\u001f]/u.test(identifier)
    && !/^(?:n[/.]?a\.?|none|unknown|not (?:available|specified)|tbd|unbekannt|neuvedeno|[.?–—-]+)$/i.test(identifier)
    ? identifier : undefined;
}

export function productIdentifiers(product = {}) {
  const result = {};
  const sku = knownIdentifier(product.sku);
  const { mpn, gtin } = getKarivMerchantIdentifiers({
    mpn: product.mpn, gtin: product.gtin, reference_number: product.referenceNumber,
  });
  if (sku) result.sku = sku;
  if (mpn) result.mpn = mpn;
  if (gtin) result[`gtin${gtin.length}`] = gtin;
  return result;
}

function germanShippingDetails() {
  const terms = getShippingTerms('DE');
  const days = (minValue, maxValue) => ({ '@type': 'QuantitativeValue', minValue, maxValue, unitCode: 'DAY' });
  return {
    '@type': 'OfferShippingDetails',
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: terms.countryCode },
    shippingRate: { '@type': 'MonetaryAmount', value: terms.shippingCost, currency: 'EUR' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      businessDays: { '@type': 'OpeningHoursSpecification', dayOfWeek: terms.handlingDays.map(day => SCHEMA + day) },
      handlingTime: days(terms.handlingMinDays, terms.handlingMaxDays),
      transitTime: days(terms.transitMinDays, terms.transitMaxDays),
    },
  };
}

export function buildProductMerchantSchema(product, { locale, url, purchasePolicy }) {
  const source = getProductPricing(product);
  const availability = getProductAvailability(product);
  const images = [...new Set([
    ...(Array.isArray(product.productImages) ? product.productImages : []), product.featuredImage,
  ].map((image) => {
    if (typeof image !== 'string' || !image.trim()) return null;
    try {
      const resolved = new URL(image, url);
      return ['https:', 'http:'].includes(resolved.protocol) ? resolved.href : null;
    } catch { return null; }
  }).filter(Boolean))];
  const summary = productLocalizedText(product, 'shortDescription', locale);
  const description = product.reviewedBuyingNote ? summary
    : productLocalizedText(product, 'productDescription', locale) || summary || productListingFacts(product, locale);
  const dealerId = product.dealerId;
  const hasOffer = Boolean(purchasePolicy) && canOrderWatch(product, purchasePolicy);
  const sellerName = hasOffer ? knownIdentifier(purchasePolicy.sellerName) : undefined;
  return {
    '@context': SCHEMA.slice(0, -1), '@type': 'Product', '@id': `${url}#product`, url,
    name: merchantPlainText(localizedField(product, 'productTitle', locale)),
    description: description || undefined,
    image: images.length ? images : undefined,
    ...productIdentifiers(product),
    brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
    model: knownIdentifier(product.model),
    category: ({ de: 'Luxusuhren', cs: 'Luxusní hodinky', fr: 'Montres de luxe', es: 'Relojes de lujo' })[locale] || 'Luxury Watches',
    ...(hasOffer && product.isPublished === true && (locale !== 'cs' || hasCzechProductCopy(product)) ? {
      offers: {
        '@type': 'Offer', url, price: source.price, priceCurrency: source.currency,
        availability: availability.schema, itemCondition: getProductCondition(product),
        shippingDetails: germanShippingDetails(),
        seller: {
          '@type': 'Organization',
          '@id': `${dealerProfileUrl(dealerId)}#dealer`,
          url: dealerProfileUrl(dealerId, locale),
          ...(sellerName && sellerName !== 'Dealer' ? { name: sellerName } : {}),
        },
      },
    } : {}),
  };
}
