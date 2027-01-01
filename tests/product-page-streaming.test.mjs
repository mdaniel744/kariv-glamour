import * as shopCardProduct from '../src/lib/shopCardProduct.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { mergeCatalogTranslations } from '../src/lib/catalogTranslations.js';
import { brandCatalogProduct } from '../src/lib/brandCatalogProduct.js';
import * as publicSeo from '../src/lib/seo.js';
import * as sanitize from '../src/lib/sanitize.js';
import * as slugs from '../src/lib/slug.js';
import * as productMerchant from '../src/lib/productMerchant.js';
import * as shipping from '../src/lib/shipping.js';
import * as productEdition from '../src/lib/productEdition.js';
import * as productIndexing from '../src/lib/productIndexing.js';
import * as editorial from '../src/lib/listingEditorial.js';
import { laterListingTranslations } from '../src/data/laterListingTranslations.js';
import * as locales from '../src/lib/locales.js';
import { attributeLabel } from '../src/lib/attributeLabels.js';
import * as productCondition from '../src/lib/productCondition.js';
import { COMPANY_DETAILS } from '../src/lib/companyDetails.js';
import * as purchasePolicyUi from '../src/lib/purchasePolicyUi.js';
import { listingCollectionPath } from '../src/lib/brandCollectionRegistry.js';
import { listingNavigation } from '../src/lib/listingNavigation.js';
import { projectListingPhotoFields } from '../src/lib/listingPhotoText.js';

const exchangeRates = { source: 'CNB', date: new Date().toISOString().slice(0, 10), rates: { EUR: 24.26, CZK: 1 } };

function loadSource(path, imports) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: path,
  });
  const module = { exports: {} };
  compileFunction(outputText, ['require', 'module', 'exports'])((specifier) => {
    assert.ok(specifier in imports, `Unexpected dependency: ${specifier}`);
    return imports[specifier];
  }, module, module.exports);
  return module.exports;
}

const watch = {
  id: 'watch-1', slug: 'rolex-daytona', sourceLocale: 'en', productTitle: 'Rolex Daytona Steel', brand: 'Rolex', brandSlug: 'catalogue-rolex',
  price: 12000, currency: 'EUR', stockQuantity: 1, availability: 'In Stock', isPublished: true, dealerId: 'dealer-1',
  productImages: ['/watch.webp'], productDescription: 'Watch description',
};

function fixture({ related = async () => [], dealer = async () => null, dealerPreview = dealer, selectedProduct = watch, productionSeo = false, localizedLinks = false } = {}) {
  const effects = [];
  const icon = () => null;
  let locale = 'en';
  const imports = {
    'server-only': {},
    '@/lib/localizedHref': { localizedHref },
    react: { ...React, useEffect: (effect) => effects.push(effect) },
    'react/jsx-runtime': jsxRuntime,
    'next/navigation': { useRouter: () => ({ push() {} }), notFound: () => { throw new Error('Not found'); } },
    'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
    'lucide-react': Object.fromEntries(['Heart', 'ShieldCheck', 'Truck', 'RotateCcw', 'Award', 'ChevronLeft', 'ChevronRight', 'MessageCircle', 'Lock', 'ShoppingBag', 'Store'].map((key) => [key, icon])),
    '@/components/LocalizedLink': ({ to, children, ...props }) => React.createElement('a', { ...props, href: to }, children),
    '@/lib/dataClient': { dataClient: { entities: { Products: {
      filter: async ({ id, isPublished }) => id === selectedProduct.id && isPublished ? [selectedProduct] : [],
    } } } },
    '@/lib/base44Data': { asArray: (rows) => rows || [] },
    '@/lib/cartContext': { useCart: () => ({ addToCart() {}, toggleWishlist() {}, isInCart: () => false, isInWishlist: () => false }) },
    '@/lib/AuthContext': { useAuth: () => ({ isAuthenticated: false }) },
    '@/lib/languageContext': { useLanguage: () => ({ locale, localePath: (href) => localizedHref(href, locale) }) },
    '@/lib/constants': { formatPrice: (price) => `EUR ${price}` },
    '@/lib/locales': locales,
    '@/hooks/useAttributeLabel': { useAttributeLabel: () => (value) => attributeLabel(value, locale) },
    '@/lib/exchangeRatesServer': { getCzkExchangeRates: async () => exchangeRates },
    '@/lib/currencyContext': {
      CurrencyProvider: ({ children }) => children,
      useStorefrontPricing: () => ({ locale, getPricing: (product) => productMerchant.getProductPricing(product), formatMoney: (price, currency = 'EUR') => `${currency} ${price}` }),
    },
    '@/lib/productMerchant': productMerchant,
    '@/lib/shopCardProduct': shopCardProduct,
    '@/lib/shipping': shipping,
    '@/lib/productEdition': productEdition,
    '@/lib/productIndexing': productIndexing,
    '@/lib/listingEditorial': editorial,
    '@/lib/listingPhotoText': { projectListingPhotoFields },
    '@/lib/purchasePolicyUi': purchasePolicyUi,
    '@/lib/purchasePolicyServer': {
      getProductPurchasePolicy: async (product) => ({
        sellerType: product.dealerId ? 'dealer' : null,
        dealerId: product.dealerId || null,
        sellerApproved: Boolean(product.dealerId),
        sellerName: product.dealerId ? product.dealerName || 'Dealer' : '',
        dealerTier: product.dealerId ? 'probationary' : null,
        purchaseRoute: product.dealerId ? 'escrow' : 'manual_review',
        directEligible: Boolean(product.dealerId),
        escrowRequired: false,
        buyerMayChooseProtection: false,
        directLimitEur: product.dealerId ? 0 : null,
        reasonCodes: product.dealerId ? ['dealer_approved'] : ['seller_unassigned'],
      }),
    },
    '@/components/shared/TrustBar': () => null,
    '@/components/checkout/PurchaseDisclosures': { ProductBuyerProtection: () => null },
    '@/lib/productCondition': productCondition,
    '@/lib/companyDetails': { COMPANY_DETAILS },
    '@/hooks/useCheckoutQuoteTime': { useCheckoutQuoteTime: () => null },
    '@/components/product/ContactSellerDialog': () => React.createElement('button', null, 'pages.productDetail.sellerContact.button'),
    '@/components/product/DealerCustomerReviewsPreview': ({ dealer: preview }) => React.createElement('section', null, preview.displayName),
    '@/components/product/ProductDealerRating': () => null,
    '@/components/shared/SafeHtml': ({ html }) => React.createElement('div', null, html),
    '@/components/product/ProductGallery': ({ title }) => React.createElement('div', { 'data-gallery': true }, title),
    '@/components/dealer/StarRating': () => null,
    '@/components/shared/MediaImage': ({ src }) => React.createElement('img', { src }),
    '@/lib/media': { getMediaVariant: (src) => src },
    '@/actions/dealerReviews': { getDealerRatingSummary: async () => null },
    '@/lib/base44Server': {
      getProductBySlug: async () => selectedProduct, getRelatedProducts: related, getDealerProfileSummary: dealer,
      loadBrandProducts: async (brand) => brand === selectedProduct.brand ? [selectedProduct] : [],
    },
    '@/lib/brandCatalogProduct': { brandCatalogProduct },
    '@/lib/listingNavigation': { listingNavigation },
    '@/lib/productDealerPreviewServer': { getProductDealerPreviewData: dealerPreview },
    '@/lib/slug': { productSlug: (product) => product.slug },
    '@/lib/seo': {
      getSiteUrl: () => 'https://example.test', localizedField: (record, key) => record?.[key] || '',
      localizedMetadata: (data) => data, safeJsonLd: JSON.stringify, SUPPORTED_LOCALES: ['en', 'de', 'cs'],
    },
  };
  if (localizedLinks) {
    imports['next/link'] = ({ children, ...props }) => React.createElement('a', props, children);
    imports['@/components/LocalizedLink'] = loadSource('src/components/LocalizedLink.jsx', imports).default;
  }
  if (productionSeo) {
    imports['@/lib/seo'] = publicSeo;
    imports['@/lib/slug'] = slugs;
    imports['@/lib/sanitize'] = sanitize;
    imports['@/components/shared/SafeHtml'] = loadSource('src/components/shared/SafeHtml.jsx', imports);
  }
  for (const [specifier, path] of [
    ['@/actions/publicBrandCards', 'src/actions/publicBrandCards.js'],
    ['@/lib/publicProductRoute', 'src/lib/publicProductRoute.js'],
    ['@/lib/localize', 'src/lib/localize.jsx'],
    ['@/components/shared/ProductCard', 'src/components/shared/ProductCard.jsx'],
    ['@/components/product/ProductDealerCard', 'src/components/product/ProductDealerCard.jsx'],
    ['@/components/product/RelatedProducts', 'src/components/product/RelatedProducts.jsx'],
    ['@/components/product/ProductPageSections', 'src/components/product/ProductPageSections.jsx'],
    ['@/page-content/ProductDetail', 'src/page-content/ProductDetail.jsx'],
    ['@/components/next-pages/ProductDetailPageClient', 'src/components/next-pages/ProductDetailPageClient.jsx'],
  ]) imports[specifier] = loadSource(path, imports);
  const route = loadSource('app/[locale]/product/[slug]/page.jsx', imports);
  return {
    route, effects, Detail: imports['@/page-content/ProductDetail'].default,
    Card: imports['@/components/shared/ProductCard'].default,
    setLocale: (value) => { locale = value; },
    setProduct: (value) => { selectedProduct = value; },
  };
}

function clientElement(tree) {
  const provider = React.Children.toArray(tree.props.children).find((element) => typeof element.type === 'function');
  return provider.props.children;
}

test('product route sends only the requested photo language and keeps the source record intact', async () => {
  const product = {
    ...watch,
    id: '530e0505-7c11-4e14-a128-72cbba7f9b6f',
    productImages: ['https://wizrktgdocaemfkzlkxp.supabase.co/storage/v1/object/public/store-images/7efd71bc-0287-4f40-8a2f-1de330c49522/products/31d9aff9-e911-4466-9d81-d65935489fc7.jpg'],
    imageAlts: [''],
  };
  const { route } = fixture({ selectedProduct: product });
  const rendered = [];
  for (const locale of ['de', 'cs']) {
    const tree = await route.default({ params: { locale, slug: product.slug } });
    rendered.push(clientElement(tree).props.product);
  }
  assert.match(rendered[0].imageAlts[0], /schwarzem Zifferblatt/);
  assert.match(rendered[1].imageAlts[0], /černým ciferníkem/);
  assert.equal(rendered[0].imageAlts.length, 1);
  assert.ok(!JSON.stringify(rendered[0]).includes(rendered[1].imageAlts[0]));
  assert.deepEqual(product.imageAlts, ['']);
});

test('the German route serializes genuine watch identifiers and the delivery service for an approved dealer', async () => {
  const product = {
    ...watch, productTitle_de: 'Rolex Daytona aus Stahl', currency: 'EUR', gtin: '4006381333931',
    referenceNumber: '116500LN', mpn: 'MPN-BEEF',
  };
  for (const dealerId of [watch.dealerId, null]) {
    const { route } = fixture({ selectedProduct: { ...product, dealerId } });
    const tree = await route.default({ params: { slug: product.slug, locale: 'de' } });
    const script = React.Children.toArray(tree.props.children).find(element => element.type === 'script');
    const node = JSON.parse(script.props.dangerouslySetInnerHTML.__html).find(item => item['@type'] === 'Product');
    if (!dealerId) {
      assert.equal(node, undefined, 'Do not emit a Product without an offer or genuine review');
      assert.ok(JSON.parse(script.props.dangerouslySetInnerHTML.__html).some(item => item['@type'] === 'BreadcrumbList'));
      continue;
    }
    assert.equal(node.gtin13, product.gtin);
    assert.equal(node.mpn, product.referenceNumber);
    assert.equal(node.offers.availability, 'https://schema.org/InStock');
    const service = node.offers.shippingDetails;
    assert.equal(service.shippingDestination.addressCountry, 'DE');
    assert.equal(service.shippingRate.value, 0);
    assert.equal(service.shippingRate.currency, 'EUR');
    assert.equal(service.deliveryTime.transitTime.maxValue, 3);
    assert.ok(service.deliveryTime.businessDays.dayOfWeek.includes('https://schema.org/Saturday'));
  }
});

test('reviewed public routes render the localized heading, seller description, metadata and matching Product schema', {
  skip: !process.env.KARIV_EDITORIAL_QA_RECORDS,
}, async () => {
  const products = JSON.parse(readFileSync(process.env.KARIV_EDITORIAL_QA_RECORDS, 'utf8'));
  assert.ok(products.length);
  const { route, setLocale, setProduct } = fixture({ productionSeo: true });
  for (const raw of products) {
    const product = { ...raw, dealerName: raw.dealerId ? 'Verified fixture business' : '' };
    if (!productIndexing.isProductIndexable(product, 'de')) continue;
    setProduct(product);
    for (const locale of ['de']) {
      setLocale(locale);
      const params = { locale, slug: slugs.productSlug(product) };
      const canonical = '/product/' + params.slug;
      const [tree, meta] = await Promise.all([route.default({ params }), route.generateMetadata({ params })]);
      const client = clientElement(tree);
      const display = client.props.product;
      const h1 = publicSeo.localizedField(display, 'productTitle', locale);
      const summary = publicSeo.localizedField(display, 'shortDescription', locale);
      const html = renderToStaticMarkup(React.cloneElement(client, { relatedSlot: null, dealerSlot: null, dealerReviewSlot: null }));
      const escaped = (text) => renderToStaticMarkup(React.createElement('span', null, text)).slice(6, -7);
      assert.ok(display.reviewedBuyingNote, product.id);
      assert.equal(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1], escaped(h1));
      assert.ok(html.includes(escaped(summary)));
      assert.ok(html.includes(escaped(display.reviewedBuyingNote)));
      const originalBody = publicSeo.localizedField(product, 'productDescription', locale);
      let expectedBody = originalBody;
      const translation = laterListingTranslations[product.id]?.[locale];
      if (translation && !product['productDescription_' + locale]) {
        expectedBody = translation;
        assert.match(expectedBody, locale === 'cs' ? /záruční karta chybí/ : /Garantiekarte fehlt/);
        assert.equal(display['productDescription_' + locale], product['productDescription_' + locale]);
        assert.equal(meta.robots.index, true);
        assert.equal(meta.alternates.languages.de, canonical);
        if (locale === 'cs') {
          assert.equal(productIndexing.isProductIndexable(product, 'cs'), true);
          assert.equal(productIndexing.isProductIndexable({ ...product, dealerId: 'different seller' }, 'cs'), false);
        }
      } else if (product.id === '93a147b6-3226-4203-9b0b-97b69a337265') {
        assert.match(originalBody, /Speedmaster/i);
        expectedBody = '';
      } else if (product.id === '95ef78ec-3b2a-4e8f-94e8-3d2b46df42e9' && locale === 'en') {
        const end = originalBody.indexOf('</p><p>Unworn<br>LONGINES');
        assert.ok(end > 0);
        expectedBody = originalBody.slice(0, end) + '</p>';
      } else if (product.id === 'ec0ba229-942f-41dd-8585-9b14e851f112' && locale === 'en') {
        assert.match(originalBody, /This beautiful Rolex/);
        expectedBody = product.productDescription;
        assert.match(expectedBody, /Patek Philippe Nautilus/);
      }
      if (expectedBody !== originalBody) {
        assert.deepEqual(display.reviewedSellerDescription, { [locale]: expectedBody });
        assert.ok(!html.includes(sanitize.sanitizeHtml(originalBody)));
        const replacement = '<p>Dealer revision for ' + product.id + ' in ' + locale + '.</p>';
        const edited = { ...product, ['productDescription_' + locale]: replacement };
        const revised = fixture({ selectedProduct: edited, productionSeo: true });
        revised.setLocale(locale);
        const updated = clientElement(await revised.route.default({ params }));
        assert.equal(updated.props.product.reviewedSellerDescription, undefined);
        const updatedHtml = renderToStaticMarkup(React.cloneElement(updated, { relatedSlot: null, dealerSlot: null, dealerReviewSlot: null }));
        assert.ok(updatedHtml.includes(replacement));
      } else {
        assert.equal(display.reviewedSellerDescription, undefined);
      }
      if (expectedBody) assert.ok(html.includes(sanitize.sanitizeHtml(expectedBody)));
      else assert.doesNotMatch(html, /class="product-description\b/);
      assert.equal(meta.title, productMerchant.productMetaTitle(display, locale));
      assert.equal(meta.description, productMerchant.productMetaDescription(display, locale));
      assert.equal(meta.alternates.canonical, canonical);

      const script = React.Children.toArray(tree.props.children).find((element) => element.type === 'script');
      const schema = JSON.parse(script.props.dangerouslySetInnerHTML.__html);
      const watchSchema = schema.find((node) => node['@type'] === 'Product');
      if (productMerchant.canOrderWatch(product, display.purchasePolicy)) {
        assert.equal(watchSchema.name, h1);
        assert.equal(watchSchema.description, summary);
        assert.equal(watchSchema.offers.availability, productMerchant.getProductAvailability(product).schema);
        assert.equal(watchSchema.offers.seller.url, publicSeo.dealerProfileUrl(product.dealerId, locale));
        assert.equal(watchSchema['@id'], publicSeo.getSiteUrl() + canonical + '#product');
      } else {
        assert.equal(watchSchema, undefined, 'unorderable watches cannot claim a purchasable offer');
      }
      const breadcrumb = schema.find((node) => node['@type'] === 'BreadcrumbList').itemListElement.at(-1);
      assert.equal(breadcrumb.name, h1);
      assert.equal(breadcrumb.item, publicSeo.getSiteUrl() + canonical);
    }
  }
});

test('a seller description override applies only to the current language and can hide the body without hiding the buying note', () => {
  const { Detail, setLocale } = fixture({ productionSeo: true });
  const product = {
    ...watch,
    productDescription_en: '<p>Unrelated English description</p>',
    productDescription_de: '<p>Beschreibung des Verkäufers</p>',
    reviewedSellerDescription: { en: '' },
    reviewedBuyingNote: 'Read this buying note.',
  };
  setLocale('en');
  const english = renderToStaticMarkup(React.createElement(Detail, { initialProduct: product }));
  assert.ok(english.includes(product.reviewedBuyingNote));
  assert.ok(!english.includes(product.productDescription_en));
  assert.doesNotMatch(english, /class="product-description\b/);
  setLocale('de');
  const german = renderToStaticMarkup(React.createElement(Detail, { initialProduct: product }));
  assert.ok(german.includes(product.productDescription_de));
});

test('product route returns the selected watch before unresolved dealer and related reads', async () => {
  const never = new Promise(() => {});
  const { route } = fixture({ dealer: () => never, related: () => never });
  const blocked = Symbol('blocked');
  const tree = await Promise.race([
    route.default({ params: Promise.resolve({ locale: 'en', slug: watch.slug }) }),
    new Promise((resolve) => setImmediate(() => resolve(blocked))),
  ]);
  assert.notEqual(tree, blocked, 'optional network reads must not block primary route output');
  const client = clientElement(tree);
  const script = React.Children.toArray(tree.props.children).find((element) => element.type === 'script');
  const breadcrumb = JSON.parse(script.props.dangerouslySetInnerHTML.__html).find((entry) => entry['@type'] === 'BreadcrumbList');
  assert.deepEqual(breadcrumb.itemListElement.map(({ position, item }) => [position, item]), [
    [1, 'https://example.test/en'], [2, 'https://example.test/en/shop'],
    [3, 'https://example.test/en/brands/catalogue-rolex'], [4, 'https://example.test/en/product/rolex-daytona'],
  ]);
  assert.equal(client.props.product.id, watch.id);
  assert.equal(client.props.dealerSlot.type, React.Suspense);
  assert.equal(client.props.relatedSlot.type, React.Suspense);
  assert.equal(client.props.dealerReviewSlot.type, React.Suspense);

  // React 18's plain HTML renderer cannot execute async server components.
  // Start the actual section readers, then represent each unresolved server
  // slot as a suspending leaf to exercise the real client/detail layout.
  function unresolvedSlot(slot) {
    const section = slot.props.children;
    const work = section.type(section.props);
    const Pending = () => { throw work; };
    return React.cloneElement(slot, {}, React.createElement(Pending));
  }
  const html = renderToStaticMarkup(React.cloneElement(client, {
    dealerSlot: unresolvedSlot(client.props.dealerSlot),
    relatedSlot: unresolvedSlot(client.props.relatedSlot),
    dealerReviewSlot: unresolvedSlot(client.props.dealerReviewSlot),
  }));
  assert.match(html, /data-gallery="true"/);
  assert.match(html, /Rolex Daytona Steel/);
  assert.match(html, /href="\/brands\/catalogue-rolex"/);
  assert.match(html, /EUR 12000/);
  assert.match(html, /pages\.productDetail\.(?:buyNow|buyWithProtection)/);
});

test('optional dealer/related failures leave the main details and dealer fallback visible', async (t) => {
  t.mock.method(console, 'error', () => {});
  const fail = async () => { throw new Error('Temporary optional service failure'); };
  const { route } = fixture({ dealer: fail, related: fail });
  const tree = await route.default({ params: { locale: 'en', slug: watch.slug } });
  const client = clientElement(tree);
  const dealerSection = client.props.dealerSlot.props.children;
  const relatedSection = client.props.relatedSlot.props.children;
  const dealerReviewSection = client.props.dealerReviewSlot.props.children;
  const [dealerNode, relatedNode, dealerReviewNode] = await Promise.all([
    dealerSection.type(dealerSection.props), relatedSection.type(relatedSection.props), dealerReviewSection.type(dealerReviewSection.props),
  ]);
  assert.equal(relatedNode, null);
  assert.equal(dealerReviewNode, null);
  const html = renderToStaticMarkup(React.cloneElement(client, { dealerSlot: dealerNode, relatedSlot: relatedNode, dealerReviewSlot: dealerReviewNode }));
  assert.match(html, /Rolex Daytona Steel/);
  assert.match(html, /data-gallery="true"/);
  assert.match(html, /View Dealer Profile/);
  assert.match(html, /dealer-profile\/dealer-1/);
});

test('resolved dealer company name/logo and related cards preserve their existing display', async () => {
  const { route } = fixture({
    dealer: async () => ({ displayName: 'Example Watches s.r.o.', logoImage: '/dealer-logo.webp' }),
    related: async () => [{ id: 'watch-2', slug: 'individual-watch', productTitle: 'Related Rolex Watch', productDescription_de: 'Old FAQ', comparisonFacts: [{ key: 'boxIncluded', value: false }] }],
  });
  const client = clientElement(await route.default({ params: { locale: 'en', slug: watch.slug } }));
  const dealerSection = client.props.dealerSlot.props.children;
  const relatedSection = client.props.relatedSlot.props.children;
  const dealerReviewSection = client.props.dealerReviewSlot.props.children;
  const projectedCards = await relatedSection.type(relatedSection.props);
  assert.equal(projectedCards.props.products[0].productDescription_de, undefined);
  assert.equal(projectedCards.props.product.productDescription, undefined);
  const html = renderToStaticMarkup(React.cloneElement(client, {
    dealerSlot: await dealerSection.type(dealerSection.props),
    relatedSlot: projectedCards,
    dealerReviewSlot: await dealerReviewSection.type(dealerReviewSection.props),
  }));
  assert.match(html, /Example Watches s\.r\.o\./);
  assert.match(html, /dealer-logo\.webp/);
  assert.match(html, /Related Rolex Watch/);
  assert.match(html, /<h3[^>]*><a[^>]*href="\/product\/individual-watch"[^>]*><span[^>]*>Related Rolex Watch<\/span><\/a><\/h3>/);
  assert.match(html, /href="\/brands\/catalogue-rolex"[^>]*>pages\.productDetail\.viewAll Rolex/);
  assert.match(html, /<dt>pages\.productDetail\.box<\/dt><dd[^>]*>no<\/dd>/);
});

test('legacy detail props still render recommendations without server slots', () => {
  const { Detail } = fixture();
  const html = renderToStaticMarkup(React.createElement(Detail, {
    id: watch.id, initialProduct: watch,
    initialRelated: [{ id: 'legacy-related', productTitle: 'Legacy related watch' }],
    initialDealerProfile: { displayName: 'Legacy dealer' },
  }));
  assert.match(html, /Rolex Daytona Steel/);
  assert.match(html, /Legacy related watch/);
  assert.match(html, /Legacy dealer/);
});

test('listing details render recorded watch disclosures and omit unanswered accessories', () => {
  const { Detail } = fixture();
  const product = { ...watch, brandSlug: '', boxIncluded: false, papersIncluded: null, serviceHistory: 'Invoice from 2024',
    polishedStatus: 'Seller reports polishing in 2021', scopeOfDelivery: 'Spare bracelet link' };
  const html = renderToStaticMarkup(React.createElement(Detail, { id: product.id, initialProduct: product }));
  for (const value of ['Invoice from 2024', 'Seller reports polishing in 2021', 'Spare bracelet link', 'pages.productDetail.notIncluded']) {
    assert.ok(html.includes(value));
  }
  assert.ok(!html.includes('pages.productDetail.papers'));
  assert.ok(!html.includes('href="/brands/'));
});

test('a listing links to its registered collection using the saved slug or a matching name', async () => {
  const product = { ...watch, brandSlug: 'rolex', collection: 'Daytona', collectionSlug: 'daytona' };
  const { route, Detail } = fixture({ selectedProduct: product });
  const tree = await route.default({ params: Promise.resolve({ locale: 'en', slug: product.slug }) });
  const selected = clientElement(tree).props.product;
  const html = renderToStaticMarkup(React.createElement(Detail, { id: selected.id, initialProduct: selected }));
  assert.match(html, /href="\/rolex\/daytona">Browse Rolex Cosmograph Daytona watches<\/a>/);
  assert.equal(listingCollectionPath({ ...product, collection: 'Datejust', collectionSlug: '' }), '/rolex/datejust');
  assert.equal(listingCollectionPath({ ...product, collection: 'Unmapped collection', collectionSlug: '' }), null);
  assert.equal(listingCollectionPath({ ...product, brandSlug: 'another-brand' }), null);
});

test('the initial HTML links to the registered brand, specific family and its guide in each storefront language', async () => {
  const product = { ...watch, brand: 'Tudor', brandSlug: '', collection: 'Black Bay', model: 'Black Bay 58' };
  const { route, Detail, setLocale } = fixture({ selectedProduct: product, localizedLinks: true });
  for (const [locale, label] of Object.entries({ de: 'Tudor Black Bay 58 Uhren ansehen' })) {
    setLocale(locale);
    const selected = clientElement(await route.default({ params: { locale, slug: product.slug } })).props.product;
    const html = renderToStaticMarkup(React.createElement(Detail, { initialProduct: selected }));
    assert.ok(html.includes(`href="/brands/tudor"`));
    assert.match(html, new RegExp(`<a[^>]*href="/tudor/black-bay-58"[^>]*>${label}</a>`));
    assert.match(html, new RegExp(`<a[^>]*href="/tudor-black-bay-guide"[^>]*>[^<]+</a>`));
  }
});

test('gallery markup uses the saved description for each image and a localized fallback for missing alts', () => {
  const childrenOnly = ({ children }) => children;
  const Gallery = loadSource('src/components/product/ProductGallery.jsx', {
    react: React, 'react/jsx-runtime': jsxRuntime, 'lucide-react': { Expand: () => null, ChevronLeft: () => null, ChevronRight: () => null },
    '@/components/ui/carousel': { Carousel: childrenOnly, CarouselContent: childrenOnly, CarouselItem: childrenOnly },
    '@/components/shared/MediaImage': ({ src, alt, title }) => React.createElement('img', { src, alt, title }),
    '@/lib/media': { getMediaVariant: (url) => url },
  }).default;
  const html = renderToStaticMarkup(React.createElement(Gallery, {
    images: ['', 'dial.webp', 'back.webp'], imageAlts: ['No associated photo', ' Blue dial ', ' '], title: 'Watch',
    imageTitles: ['', 'The blue dial'], imageDescriptions: ['', 'Minute track around the dial.'],
    labels: { imageCount: (n, total) => `Photo ${n} of ${total}`, view: (n) => `View ${n}` },
  }));
  assert.match(html, /src="dial.webp" alt="Blue dial"/);
  assert.match(html, /title="The blue dial"/);
  assert.match(html, />Minute track around the dial\.<\/p>/);
  assert.match(html, /src="back.webp" alt="Watch - Photo 2 of 2"/);
  assert.ok(!html.includes('No associated photo'));
});

test('German cards omit unknown grades and years and retain the published price and watch route', () => {
  const { Card, setLocale } = fixture();
  setLocale('de');
  const render = (fields) => renderToStaticMarkup(React.createElement(Card, { product: { ...watch, ...fields } }));
  const graded = render({ condition: 'Very Good', yearOfProduction: 'N/A' });
  assert.match(graded, />Sehr gut<\/p>/);
  assert.match(graded, /href="\/product\/rolex-daytona"/);
  assert.match(graded, /EUR 12000/);
  assert.doesNotMatch(graded, /N\/A|Sehr gut ·/);
  assert.match(render({ condition: 'Unworn', yearOfProduction: 2022 }), />Ungetragen · 2022<\/p>/);
  assert.match(render({ condition: 'Unknown', yearOfProduction: 2021 }), />2021<\/p>/);
  assert.match(render({ condition: 'N/A', merchantCondition: 'used' }), />Gebraucht<\/p>/);
  assert.doesNotMatch(render({ condition: 'Not specified', yearOfProduction: 'unbekannt' }), /Not specified|unbekannt| · /);
});

test('storefront cards, detail headings, descriptions and metadata follow the selected product language', () => {
  const titles = { en: 'Steel watch English', de: 'Stahluhr Deutsch', cs: 'Ocelové hodinky česky' };
  const descriptions = { en: 'English watch description.', de: 'Deutsche Uhrenbeschreibung.', cs: 'Český popis hodinek.' };
  const summaries = { en: 'English summary', de: 'Deutsche Kurzbeschreibung', cs: 'Český krátký popis' };
  const rows = ['en', 'de', 'cs'].flatMap((locale) => [
    { entity_id: watch.id, locale, field_name: 'name', value: titles[locale] },
    { entity_id: watch.id, locale, field_name: 'description', value: `<p>${descriptions[locale]}</p>` },
    { entity_id: watch.id, locale, field_name: 'short_description', value: summaries[locale] },
    { entity_id: watch.id, locale, field_name: 'meta_title', value: `SEO ${titles[locale]}` },
    { entity_id: watch.id, locale, field_name: 'meta_description', value: `SEO ${summaries[locale]}` },
  ]);
  const product = { ...watch, ...mergeCatalogTranslations('product', rows)[watch.id] };
  const { Card, Detail, setLocale } = fixture();
  // Reuse exactly the same record while changing only the selected language.
  for (const locale of ['de', 'cs', 'en', 'de']) {
    setLocale(locale);
    const title = titles[locale];
    const description = descriptions[locale];
    const otherTitle = locale === 'de' ? 'Steel watch English' : 'Stahluhr Deutsch';
    const cardHtml = renderToStaticMarkup(React.createElement(Card, { product }));
    const detailHtml = renderToStaticMarkup(React.createElement(Detail, { id: product.id, initialProduct: product }));
    assert.ok(cardHtml.includes(title));
    assert.ok(detailHtml.includes(title));
    assert.ok(detailHtml.includes(description));
    assert.ok(detailHtml.includes('data-product-short-description'));
    assert.ok(detailHtml.includes(summaries[locale]));
    assert.equal(productMerchant.productMetaTitle(product, locale), `SEO ${title}`);
    assert.equal(productMerchant.productMetaDescription(product, locale), `SEO ${summaries[locale]}`);
    assert.ok(cardHtml.includes('EUR 12000'));
    assert.ok(detailHtml.includes('EUR 12000'));
    assert.ok(!cardHtml.includes(otherTitle));
    assert.ok(!detailHtml.includes(otherTitle));
    assert.equal(publicSeo.localizedField(product, 'productTitle', locale), title);
    assert.equal(publicSeo.localizedField(product, 'productDescription', locale), `<p>${description}</p>`);
  }
});

test('all five product editions agree on the watch, SEO, structured data, order link and shipping destination', async () => {
  const row = {
    ...watch, sourceLocale: 'de', dealerName: 'Chronos Berlin', referenceNumber: '116500LN',
    productTitle: 'Rolex Daytona aus Stahl', productTitle_de: 'Rolex Daytona aus Stahl',
    productDescription_de: 'Diese Uhr hat ein schwarzes Zifferblatt und ein Armband aus Edelstahl.',
    caseMaterial: 'Stainless Steel', movementType: 'Automatic', dialColor: 'Black',
    caseDiameter: '40 mm', condition: 'Good', yearOfProduction: 2021, boxIncluded: true, papersIncluded: false,
    productImages: ['https://catalog.test/photo.jpg'], imageAlts: ['Schwarzes Zifferblatt'],
  };
  const product = productEdition.projectProductLanguages(row, { ...row, reviewedCardTitle: { de: row.productTitle_de } }, true);
  const { route, setLocale } = fixture({ selectedProduct: product, productionSeo: true, localizedLinks: true });
  for (const [locale, expected] of Object.entries({
    de: /schwarzes Zifferblatt/, en: /there are no papers/, cs: /doklady chybí/,
    fr: /pas les papiers/, es: /sin documentación/,
  })) {
    setLocale(locale);
    const params = { locale, slug: product.slug };
    const [tree, meta] = await Promise.all([route.default({ params }), route.generateMetadata({ params })]);
    const client = clientElement(tree);
    const html = renderToStaticMarkup(React.cloneElement(client, { relatedSlot: null, dealerSlot: null, dealerReviewSlot: null }));
    const script = React.Children.toArray(tree.props.children).find(element => element.type === 'script');
    const graph = JSON.parse(script.props.dangerouslySetInnerHTML.__html);
    const listing = graph.find(entry => entry['@type'] === 'Product');
    const breadcrumbs = graph.find(entry => entry['@type'] === 'BreadcrumbList').itemListElement;
    const canonical = localizedHref('/product/' + row.slug, locale);
    assert.equal(meta.alternates.canonical, canonical);
    assert.equal(meta.alternates.languages[locale], canonical);
    assert.equal(meta.robots.index, true);
    assert.match(html, expected);
    assert.match(listing.description, expected);
    assert.equal(listing.name, client.props.product.productTitle);
    assert.equal(listing.offers.priceCurrency, 'EUR');
    assert.equal(listing.offers.shippingDetails.shippingDestination.addressCountry, 'DE');
    assert.equal(listing.url, publicSeo.getSiteUrl() + canonical);
    assert.equal(listing.offers.url, listing.url);
    assert.equal(listing.offers.seller.url, publicSeo.dealerProfileUrl(row.dealerId, locale));
    assert.equal(breadcrumbs.at(-1).item, listing.url);
    assert.equal(breadcrumbs[1].item, publicSeo.getSiteUrl() + localizedHref('/shop', locale));
    assert.ok(html.includes('href="' + localizedHref('/checkout/' + row.id, locale) + '"'));
    if (locale !== 'de') {
      assert.doesNotMatch(html, /Schwarzes Zifferblatt|aus Edelstahl/i);
      assert.doesNotMatch(meta.description, /Schwarzes Zifferblatt|aus Edelstahl/i);
      assert.equal(client.props.product.productDescription_de, undefined);
    }
  }
  assert.equal(row.productTitle_fr, undefined);
});

test('stale copy and discontinued payment terms stay out of translated listings', () => {
  const row = {
    ...watch, id: '93a147b6-3226-4203-9b0b-97b69a337265', sourceLocale: 'de', model: 'Daytona',
    productTitle_cs: 'Cizí hodinky', productDescription_cs: 'Hodinky od jiného prodejce.',
    productDescription_fr: '<p>Cette montre est payable via PayPal.</p>',
    productDescription_es: '<p>El reloj tiene una esfera azul.</p>', dialColor: 'Blue',
  };
  const product = productEdition.projectProductLanguages(row, { reviewedCardTitle: {} }, true);
  assert.doesNotMatch(product.productTitle_cs, /Cizí/);
  assert.doesNotMatch(product.productDescription_cs, /jiného/);
  assert.doesNotMatch(product.productDescription_fr, /PayPal/);
  assert.match(product.productTitle_fr, /cadran bleu/);
  assert.equal(product.productDescription_es, row.productDescription_es);
  assert.doesNotMatch(product.productDescription_es, /estuche|documentación/);
});
