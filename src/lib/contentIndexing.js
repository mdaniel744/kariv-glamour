import { normalizeLocale, SUPPORTED_LOCALES } from './locales.js';
import { getProductAvailability, getProductPricing, merchantPlainText } from './productMerchant.js';

export function germanEditorialField(record, field) {
  const translated = record?.[field + '_de'];
  if (merchantPlainText(translated)) return translated;
  if (normalizeLocale(record?.language, null) !== 'de') return '';
  const source = record?.[field];
  if (!merchantPlainText(source)) return '';
  // Some bilingual editors copied the first translation into the unlabelled column.
  return ['en', 'cs'].some((lang) => record[field + '_' + lang] === source) ? '' : source;
}

export function indexableLegalLocales(page) {
  if (!germanEditorialField(page, 'content') || !germanEditorialField(page, 'title')) return [];
  return SUPPORTED_LOCALES.filter(lang => lang === 'de' || (
    merchantPlainText(page['title_' + lang]) && merchantPlainText(page['content_' + lang]) &&
    page['content_' + lang] !== germanEditorialField(page, 'content')
  ));
}

export function germanBrandFaqs(brand) {
  const faqs = brand?.faqs_de || (normalizeLocale(brand?.language, null) === 'de' ? brand?.faqs : null);
  return Array.isArray(faqs) ? faqs.filter((faq) => merchantPlainText(faq?.question) && merchantPlainText(faq?.answer)) : [];
}

export function indexableBrandLocales(brand, hasInventory) {
  if (hasInventory) return [...SUPPORTED_LOCALES];
  const name = merchantPlainText(brand?.brandName_de || brand?.brandName).toLowerCase();
  const descriptions = ['longDescription', 'shortDescription'].map((field) => merchantPlainText(germanEditorialField(brand, field)));
  if (descriptions.some((description) => description && description.toLowerCase() !== name)) return ['de'];
  return germanBrandFaqs(brand).length ? ['de'] : [];
}

// Products exposed by the catalogue have already passed dealer, language,
// duplicate-slug and publication checks. Stock and a public EUR price are
// necessary for a shopping destination, even when an old listing stays online.
export function hasCurrentOffer(product) {
  if (!product || !getProductAvailability(product).inStock) return false;
  const price = getProductPricing(product);
  return price.currency === 'EUR' && price.price != null;
}
