import { SUPPORTED_LOCALES } from './locales.js';
import { merchantPlainText } from './productMerchant.js';

// The legacy bilingual editor saved the first available DE/EN value in the
// unlabeled field. Preserve those established URLs when no translation exists.
function contentLocales(record, hasCopy) {
  if (!record) return [];
  const translated = SUPPORTED_LOCALES.filter((locale) => hasCopy('_' + locale));
  if (translated.length || !hasCopy('')) return translated;
  if (record.language) return SUPPORTED_LOCALES.includes(record.language) ? [record.language] : [];
  return ['de', 'en'];
}

export function indexableLegalLocales(page) {
  return contentLocales(page, (suffix) => merchantPlainText(page['content' + suffix])
    && merchantPlainText(page['title' + suffix] || page.title));
}

export function indexableBrandLocales(brand, hasInventory) {
  if (hasInventory) return SUPPORTED_LOCALES;
  return contentLocales(brand, (suffix) => {
    const name = merchantPlainText(brand['brandName' + suffix] || brand.brandName).toLowerCase();
    const descriptions = ['longDescription', 'shortDescription'].map((field) => merchantPlainText(brand[field + suffix]));
    if (descriptions.some((description) => description && description.toLowerCase() !== name)) return true;
    const faqs = brand['faqs' + suffix];
    return Array.isArray(faqs) && faqs.some((faq) => merchantPlainText(faq?.question) && merchantPlainText(faq?.answer));
  });
}
