import { SUPPORTED_LOCALES } from './locales.js';
import { merchantPlainText } from './productMerchant.js';

function hasText(value) {
  return typeof value === 'string' && Boolean(merchantPlainText(value));
}

export function indexableGuideLocales(guide) {
  if (!guide || (!hasText(guide.slug) && !hasText(guide.id))) return [];
  const translated = SUPPORTED_LOCALES.filter((locale) =>
    hasText(guide[`title_${locale}`]) && hasText(guide[`content_${locale}`]),
  );
  if (translated.length) return translated;
  // Legacy articles predate language-specific fields and were published in
  // the German and English storefronts. Czech requires an actual translation.
  if (!hasText(guide.title) || !hasText(guide.content)) return [];
  if (guide.language === 'de' || guide.language === 'en') return [guide.language];
  return guide.language === 'cs' ? [] : ['de', 'en'];
}
