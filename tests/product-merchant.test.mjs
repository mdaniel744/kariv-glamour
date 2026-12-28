import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildProductMerchantSchema, getProductAvailability, getProductCondition, getProductPricing,
  merchantPlainText, productIdentifiers, productMetaDescription,
  productMetaTitle, productLocalizedText, productListingFacts,
} from '../src/lib/productMerchant.js';
import { selectShopResults } from '../src/lib/shopSearch.js';

const dealerId = 'dealer-alpha';
const purchasePolicy = { dealerId, sellerApproved: true, purchaseRoute: 'escrow', sellerName: 'Atelier Alpha' };
const options = { locale: 'en', url: 'https://24kariv.com/en/product/watch', purchasePolicy };
test('an escrow outage prevents an offer even for a vetted dealer with the exact listing price', () => {
  const policy = { ...purchasePolicy, purchaseRoute: 'manual_review', escrowRequired: true,
    sourceValueEur: 2500, reasonCodes: ['escrow_payment_unavailable'] };
  const offer = (changes = {}, watch = {}) => buildProductMerchantSchema({ ...product, ...watch }, {
    locale: 'de', url: 'https://24kariv.com/product/watch', purchasePolicy: { ...policy, ...changes },
  }).offers;
  assert.equal(offer(), undefined);
  for (const changes of [{ sellerApproved: false }, { dealerId: 'other' }, { escrowRequired: false },
    { sourceValueEur: 3000 }, { reasonCodes: [] }, { reasonCodes: ['escrow_payment_unavailable', 'hold'] }]) {
    assert.equal(offer(changes), undefined);
  }
  for (const watch of [{ currency: 'USD' }, { stockQuantity: 0 }, { isPublished: false }]) {
    assert.equal(offer({}, watch), undefined);
  }
});
const product = {
  id: 'watch', dealerId, isPublished: true, productTitle_en: 'Example watch', productTitle_de: 'Beispieluhr',
  productDescription_en: '<p>Blue dial &amp; steel case.</p>', productDescription_de: '<p>Blaues Zifferblatt &amp; Stahlgehäuse.</p>',
  price: 3000, salePrice: 2500, currency: 'EUR', stockQuantity: 1, availability: 'In Stock', condition: 'Excellent',
};

test('translated SEO fields win and untranslated English SEO never outranks localized product copy', () => {
  for (const locale of ['de', 'cs']) {
    const input = { ...product, metaTitle: 'English SEO', metaDescription: 'English snippet',
      [`productTitle_${locale}`]: 'Localized name', [`shortDescription_${locale}`]: 'Localized summary',
      [`metaTitle_${locale}`]: 'Localized SEO title', [`metaDescription_${locale}`]: 'Localized SEO description' };
    assert.equal(productMetaTitle(input, locale), 'Localized SEO title');
    assert.equal(productMetaDescription(input, locale), 'Localized SEO description');
    assert.equal(productLocalizedText(input, 'shortDescription', locale), 'Localized summary');
    delete input[`metaTitle_${locale}`];
    delete input[`metaDescription_${locale}`];
    assert.equal(productMetaTitle(input, locale), 'Localized name');
    assert.equal(productMetaDescription(input, locale), 'Localized summary');
    assert.equal(productLocalizedText({ shortDescription: 'English summary' }, 'shortDescription', locale), '');
  }
  assert.equal(productMetaTitle({ metaTitle: 'English SEO title' }, 'en'), 'English SEO title');
});

test('an unreviewed watch can be described in all locales from its seller-entered facts', () => {
  const watch = { productTitle: 'Tudor Black Bay', productTitle_de: 'Tudor Black Bay', productTitle_cs: 'Tudor Black Bay',
    yearOfProduction: 2020, referenceNumber: 'M79030N', caseDiameter: '39.5 mm', condition: 'Very Good',
    boxIncluded: true, papersIncluded: false, sku: 'DEALER-481' };
  const expected = {
    en: ['39.5 mm', 'very good', 'includes a box', 'without papers'],
    de: ['39,5 mm', 'sehr gut', 'Box gehört', 'ohne Papiere'],
    cs: ['39,5 mm', 'velmi dobrý', 'krabička', 'bez dokladů'],
  };
  for (const [locale, words] of Object.entries(expected)) {
    const summary = productListingFacts(watch, locale);
    for (const word of ['M79030N', '2020', 'DEALER-481', ...words]) assert.ok(summary.includes(word), locale + ': ' + word);
    assert.equal(productMetaDescription(watch, locale), summary);
    assert.ok(productMetaTitle(watch, locale).includes('M79030N'));
    assert.notEqual(productMetaTitle({ ...watch, referenceNumber: 'M79030B' }, locale), productMetaTitle(watch, locale));
    assert.notEqual(productMetaTitle({ ...watch, sku: 'DEALER-482' }, locale), productMetaTitle(watch, locale));
    assert.notEqual(productListingFacts({ ...watch, sku: 'DEALER-482' }, locale), summary);
    assert.doesNotMatch(summary, /certif|authentic|warrant|garant|záruk|skladem|in stock/i);
  }
  assert.equal((productMetaTitle({ ...watch, productTitle: 'Tudor M79030N from 2020' }, 'en').match(/M79030N/g) || []).length, 1);
  assert.equal(productMetaDescription({ ...watch, metaDescription_cs: 'Vlastní popis prodejce' }, 'cs'), 'Vlastní popis prodejce');
});

test('sparse facts and missing translations never manufacture product details', () => {
  const empty = { productTitle: 'Unspecific English name', referenceNumber: 'N/A', sku: '—', condition: 'unknown',
    merchantCondition: 'used', yearOfProduction: 'unknown', caseDiameter: '40', boxIncluded: null, papersIncluded: null };
  for (const locale of ['en', 'de', 'cs']) assert.equal(productListingFacts(empty, locale), '');
  const translated = { ...empty, brand: 'Tudor', model: 'Tudor Black Bay', caseDiameter: '39 mm' };
  const summary = productListingFacts(translated, 'cs');
  assert.ok(summary.startsWith('Tudor Black Bay.'));
  assert.ok(summary.includes('39 mm'));
  assert.ok(!summary.includes(empty.productTitle));
  assert.equal(buildProductMerchantSchema({ ...translated, productDescription: 'English body' }, { ...options, locale: 'cs' }).description, summary);
});

test('active price only uses a positive saved sale below a valid regular price', () => {
  assert.equal(getProductPricing(product).price, 2500);
  for (const salePrice of [0, -100, 3000, 4000, Infinity, 'not a price', null]) {
    const pricing = getProductPricing({ ...product, salePrice });
    assert.equal(pricing.price, 3000);
    assert.equal(pricing.salePrice, null);
  }
  assert.equal(getProductPricing({ price: '3000', salePrice: '2500' }).price, 2500);
  assert.equal(getProductPricing({ price: null, salePrice: 2500 }).price, null);
});

test('the product schema and shop sort use the same active amount', () => {
  const a = { ...product, id: 'a', salePrice: 9000 };
  const b = { ...product, id: 'b', price: 4000, salePrice: 2000 };
  assert.deepEqual(selectShopResults([a, b], { sort: 'price_low' }).items.map(({ id }) => id), ['b', 'a']);
  assert.equal(buildProductMerchantSchema(a, options).offers.price, 3000);
  assert.equal(buildProductMerchantSchema(b, options).offers.price, 2000);
  assert.equal(selectShopResults([a], { maxPrice: 3500 }).totalCount, 1);
});

test('a foreign-currency watch retains its listing price without advertising a payable offer', () => {
  assert.equal(getProductPricing({ ...product, currency: ' usd ' }).currency, 'USD');
  assert.equal(buildProductMerchantSchema({ ...product, currency: 'USD' }, options).offers, undefined);
  assert.equal(getProductPricing({ ...product, currency: '' }).currency, null);
  assert.equal(getProductPricing({ ...product, currency: 'not-currency' }).currency, null);
});

test('stock zero, missing stock, reservations and coming-soon watches are not advertised as purchasable', () => {
  assert.equal(getProductAvailability(product).inStock, true);
  for (const updates of [
    { stockQuantity: 0 }, { stockQuantity: -1 }, { stockQuantity: null }, { stockQuantity: 'unknown' },
    { availability: 'Reserved' }, { availability: 'Coming Soon' }, { availability: 'Sold' }, { isPublished: false },
  ]) {
    const availability = getProductAvailability({ ...product, ...updates });
    assert.equal(availability.inStock, false);
    assert.equal(availability.schema, 'https://schema.org/OutOfStock');
  }
  assert.equal(getProductAvailability({ ...product, availability: 'Reserved' }).labelKey, 'reserved');
});

test('only explicit known condition evidence is included and unworn never implies new', () => {
  assert.equal(getProductCondition({ condition: 'New' }), 'https://schema.org/NewCondition');
  assert.equal(getProductCondition({ condition: 'Excellent' }), 'https://schema.org/UsedCondition');
  assert.equal(getProductCondition({ condition: 'Refurbished' }), 'https://schema.org/RefurbishedCondition');
  for (const condition of ['Unworn', 'Vintage', '', 'Unknown']) assert.equal(getProductCondition({ condition }), undefined);
});

test('structured identifiers use the same watch reference and GTIN rules as the German XML feed', () => {
  assert.equal(buildProductMerchantSchema({ ...product, model: 'Daytona' }, options).model, 'Daytona');
  assert.equal(buildProductMerchantSchema({ ...product, model: 'N/A' }, options).model, undefined);
  assert.deepEqual(productIdentifiers({ referenceNumber: '116500LN', gtin: 'not-known', sku: 'N/A', mpn: '' }), { mpn: '116500LN' });
  assert.deepEqual(productIdentifiers({ referenceNumber: '91350-0005', mpn: 'TUD-1926-ABCD' }), { mpn: '91350-0005' });
  assert.deepEqual(productIdentifiers({ mpn: 'TUD-1926-ABCD' }), {});
  assert.deepEqual(productIdentifiers({ sku: 'KG-1', mpn: '116500LN', gtin: '4006381333931' }), {
    sku: 'KG-1', mpn: '116500LN', gtin13: '4006381333931',
  });
  for (const gtin of ['4006381333932', '0000000000000', '12345', 'https://example.com/gtin/4006381333931']) {
    assert.deepEqual(productIdentifiers({ gtin }), {});
  }
});

test('descriptions are readable plain text without tags, script contents or encoded entities', () => {
  assert.equal(merchantPlainText('<p>Geh&auml;use &amp; Zifferblatt &#8212; 40&nbsp;mm</p><script>bad()</script>'), 'Gehäuse & Zifferblatt — 40 mm');
  assert.equal(merchantPlainText('<style>body {color:red}</style><div>Steel</div>'), 'Steel');
  assert.equal(merchantPlainText('&#x1F550; &#0;'), '🕐');
  for (const locale of ['en', 'de']) {
    const schema = buildProductMerchantSchema(product, { ...options, locale });
    assert.equal(schema.name, product[`productTitle_${locale}`]);
    assert.ok(!schema.description.includes('<p>'));
    assert.ok(!schema.description.includes('&amp;'));
  }
});

test('full product schema keeps the description while meta snippets finish at a word boundary', () => {
  const description = 'A precise description of the particular watch. '.repeat(20);
  const input = { ...product, productDescription_en: `<p>${description}</p>` };
  assert.equal(buildProductMerchantSchema(input, options).description, description.trim());
  const meta = productMetaDescription(input, 'en', 70);
  assert.ok(meta.length <= 70);
  assert.ok(meta.endsWith('…'));
  assert.ok(description.startsWith(meta.slice(0, -1) + ' '));
});

test('missing/invalid price, currency or publication status does not produce a fabricated offer', () => {
  for (const updates of [{ price: null }, { price: 0 }, { price: -1 }, { currency: 'not valid' }, { isPublished: false }]) {
    assert.equal(buildProductMerchantSchema({ ...product, ...updates }, options).offers, undefined);
  }
  for (const change of [{ stockQuantity: 0 }, { availability: 'Sold' }, { availability: 'Reserved' }]) {
    assert.equal(buildProductMerchantSchema({ ...product, ...change }, options).offers, undefined);
  }
});

test('real product images resolve to absolute URLs and unsupported image schemes are excluded', () => {
  const schema = buildProductMerchantSchema({ ...product, productImages: ['/images/watch.png', 'https://cdn.test/watch.png', 'javascript:alert(1)'] }, options);
  assert.deepEqual(schema.image, ['https://24kariv.com/images/watch.png', 'https://cdn.test/watch.png']);
  assert.equal(schema.aggregateRating, undefined);
  assert.equal(schema.offers.priceValidUntil, undefined);
  assert.equal(schema.offers.hasMerchantReturnPolicy, undefined);
});

test('structured offers identify the approved assigned dealer across languages', () => {
  for (const locale of ['de', 'en']) {
    const { seller } = buildProductMerchantSchema(product, { ...options, locale }).offers;
    assert.deepEqual(seller, {
      '@type': 'Organization', '@id': 'https://24kariv.com/dealer-profile/dealer-alpha#dealer',
      name: 'Atelier Alpha', url: 'https://24kariv.com/dealer-profile/dealer-alpha',
    });
  }
  assert.equal(buildProductMerchantSchema({ ...product, dealerId: null }, options).offers, undefined);
  for (const assessment of [null, { ...purchasePolicy, sellerApproved: false }, { ...purchasePolicy, dealerId: 'other' },
    { ...purchasePolicy, purchaseRoute: 'manual_review' }, { ...purchasePolicy, purchaseRoute: undefined }]) {
    assert.equal(buildProductMerchantSchema(product, { ...options, purchasePolicy: assessment }).offers, undefined);
  }
  const unnamed = buildProductMerchantSchema(product, { ...options, purchasePolicy: { ...purchasePolicy, sellerName: 'Dealer' } });
  assert.equal(unnamed.offers.seller.name, undefined);
});

test('German EUR offers disclose free German delivery and separate handling and transit windows', () => {
  const german = buildProductMerchantSchema(product, { ...options, locale: 'de' }).offers.shippingDetails;
  assert.equal(german.shippingDestination.addressCountry, 'DE');
  const days = german.deliveryTime.businessDays.dayOfWeek;
  assert.ok(days.includes('https://schema.org/Saturday') && !days.includes('https://schema.org/Sunday'));
  assert.deepEqual(german.shippingRate, { '@type': 'MonetaryAmount', value: 0, currency: 'EUR' });
  for (const interval of [german.deliveryTime.handlingTime, german.deliveryTime.transitTime]) {
    assert.deepEqual(interval, { '@type': 'QuantitativeValue', minValue: 1, maxValue: 3, unitCode: 'DAY' });
  }
  assert.equal(buildProductMerchantSchema(product, options).offers.shippingDetails, undefined);
});

test('visible product and card prices use the same helpers as structured data and unavailable purchases are disabled', () => {
  const detail = readFileSync(new URL('../src/page-content/ProductDetail.jsx', import.meta.url), 'utf8');
  const card = readFileSync(new URL('../src/components/shared/ProductCard.jsx', import.meta.url), 'utf8');
  for (const source of [detail, card]) {
    assert.match(source, /useStorefrontPricing\(\)/);
    assert.match(source, /getPricing\(product\)/);
    assert.match(source, /formatPrice\(pricing\.price, pricing\.currency\)/);
    assert.doesNotMatch(source, /formatPrice\(product\.(salePrice|price)\)/);
  }
  assert.match(detail, /canPurchase = canOrderWatch\(product, purchasePolicy\)/);
  assert.match(detail, /canRequest = locale === 'de' && canRequestWatch\(product, purchasePolicy\)/);
  assert.match(detail, /canProceed = canPurchase \|\| canRequest/);
  assert.match(detail, /if \(!canProceed\) return/);
  const route = readFileSync(new URL('../app/[locale]/product/[slug]/page.jsx', import.meta.url), 'utf8');
  assert.match(route, /buildProductMerchantSchema\(displayProduct, \{ locale, url: productUrl, exchangeRates, purchasePolicy: rawPurchasePolicy \}\)/);
  assert.doesNotMatch(route, /PreOrder|referenceNumber \|\| undefined|salePrice \|\| product\.price/);
});
