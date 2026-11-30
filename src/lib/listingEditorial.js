import { productLocalizedText, merchantPlainText } from './productMerchant.js';
import { matchesReviewedLocale } from './listingEditorialEvidence.js';
import milgauss from '../data/listing-editorial/milgauss.js';
import moonwatch from '../data/listing-editorial/moonwatch.js';
import specialist from '../data/listing-editorial/specialist.js';
import chronographs from '../data/listing-editorial/chronographs.js';
import cartier from '../data/listing-editorial/cartier.js';
import preowned from '../data/listing-editorial/preowned.js';
import mixedFirstEditions from '../data/listing-editorial/mixedFirstEditions.js';
import rolexDealerOffers from '../data/listing-editorial/rolexDealerOffers.js';
import omegaDealerOffers from '../data/listing-editorial/omegaDealerOffers.js';
import cartierDealerOffers from '../data/listing-editorial/cartierDealerOffers.js';
import patekDealerOffers from '../data/listing-editorial/patekDealerOffers.js';
import independentSportWatches from '../data/listing-editorial/independentSportWatches.js';
import breitlingHighlights from '../data/listing-editorial/breitlingHighlights.js';
import patekAdditionalOffers from '../data/listing-editorial/patekAdditionalOffers.js';
import cartierAdditionalOffers from '../data/listing-editorial/cartierAdditionalOffers.js';
import rolexCollectorOffers from '../data/listing-editorial/rolexCollectorOffers.js';
import omegaCollectorOffers from '../data/listing-editorial/omegaCollectorOffers.js';
import cartierCollectorOffers from '../data/listing-editorial/cartierCollectorOffers.js';
import breitlingCollectorOffers from '../data/listing-editorial/breitlingCollectorOffers.js';
import sportCollectorOffers from '../data/listing-editorial/sportCollectorOffers.js';
import patekCollectorOffers from '../data/listing-editorial/patekCollectorOffers.js';
import rolexConditionNotes from '../data/listing-editorial/rolexConditionNotes.js';
import omegaConditionNotes from '../data/listing-editorial/omegaConditionNotes.js';
import rolexReferenceOffers from '../data/listing-editorial/rolexReferenceOffers.js';
import omegaReferenceOffers from '../data/listing-editorial/omegaReferenceOffers.js';
import cartierReferenceOffers from '../data/listing-editorial/cartierReferenceOffers.js';
import breitlingReferenceOffers from '../data/listing-editorial/breitlingReferenceOffers.js';
import sportReferenceOffers from '../data/listing-editorial/sportReferenceOffers.js';
import patekReferenceOffers from '../data/listing-editorial/patekReferenceOffers.js';

const reviewedOffers = {
  ...milgauss, ...moonwatch, ...specialist, ...chronographs, ...cartier, ...preowned, ...mixedFirstEditions,
  ...rolexDealerOffers, ...omegaDealerOffers, ...cartierDealerOffers, ...patekDealerOffers,
  ...independentSportWatches, ...breitlingHighlights, ...patekAdditionalOffers,
  ...cartierAdditionalOffers,
  ...rolexCollectorOffers, ...omegaCollectorOffers, ...cartierCollectorOffers, ...breitlingCollectorOffers,
  ...sportCollectorOffers, ...patekCollectorOffers, ...rolexConditionNotes, ...omegaConditionNotes,
  ...rolexReferenceOffers, ...omegaReferenceOffers, ...cartierReferenceOffers, ...breitlingReferenceOffers,
  ...sportReferenceOffers, ...patekReferenceOffers,
};

// When the seller hasn't written a summary, quote a complete, watch-specific
// sentence from their own description in the requested language. Leave sparse
// listings alone rather than assigning every dealer the same sales pitch.
const watchDetail = {
  en: /\b(?:bracelet|clasp|strap|dial|caseback|case back|service|serviced|engraving|receipt|booklets?|patina|calib(?:er|re)|crystal|bezel)\b/i,
  de: /(?:armband|schließe|zifferblatt|gehäuseboden|revision|wartung|gravur|kaufbeleg|patina|kaliber|lünette|hesalit|saphirglas)/i,
  cs: /(?:náram|spon[ayěu]|řemín|řemen|ciferník|číselník|dýnk|servis|rytin|účten|patin|kalibr|lunet|sklíčk)/i,
};
// A part name alone can also describe a store policy ("bracelet sizing on request").
// Require a measurement, date, material, colour or alteration in the same sentence.
const specific = {
  en: /(?:\b(?:19|20)\d{2}\b|\d[\d.,]*\s*(?:mm|cm|inch)|\b(?:black|white|blue|silver|green|grey|gray|champagne|steel|gold|platinum|titanium|ceramic|engraved|refinished|replaced|scratched)\b)/i,
  de: /(?:\b(?:19|20)\d{2}\b|\d[\d.,]*\s*(?:mm|cm|zoll)|schwarz|weiß|blau|silber|grün|anthrazit|champagner|edelstahl|gold|platin|titan|keramik|graviert|ausgetauscht|ersetzt)/i,
  cs: /(?:\b(?:19|20)\d{2}\b|\d[\d.,]*\s*(?:mm|cm|palc)|čern|bíl|modr|stříbr|zelen|ocel|zlat|platin|titan|keram|vyryt|vyměně|poškráb)/i,
};
const storeLanguage = {
  en: /(?:authentic|warrant|guarant|shipping|\bship\b|insuranc|complimentar|upon request|all (?:our|watches)|delivery|contact us|we sell|about us|investment|technical specification)/iu,
  de: /(?:garanti|versand|lieferung|echtheit|kontakt|kostenlos|auf anfrage|abzuschließen|wartungsnachweis|wir sind stolz|unsere[nr]? beschreibung|technische daten|wertanlage|ultra.exklusiv)/iu,
  cs: /(?:doprava|doručen|z[aá]ruk|pravost|kontakt|na (?:vy)?žádání|bezplat|odeslán|před nákupem|obvykle zakázkov|technické údaje|investic)/iu,
};

function sellerExcerpt(product, locale) {
  const html = product[`productDescription_${locale}`] || (locale === 'en' && product.productDescription);
  if (!html) return '';
  const paragraphs = String(html).split(/<\/(?:p|li|div|tr)>|<br\s*\/?>|[\r\n]+/iu);
  for (const paragraph of paragraphs) {
    const sentences = merchantPlainText(paragraph).split(/(?<=[.!?])\s+(?=[\p{Lu}„“‘"])/u);
    for (const sentence of sentences) {
      if (sentence.length >= 48 && sentence.length <= 160 && /[.!?]$/.test(sentence)
        && watchDetail[locale].test(sentence) && specific[locale].test(sentence)
        && !/(?:https?:|www\.|@|fedex)/i.test(sentence) && !storeLanguage[locale].test(sentence)) return sentence;
    }
  }
  return '';
}

// A storefront projection only. Never write these fields back to a dealer row.
// Pass the original record to index eligibility, routing and purchase logic.
export function withReviewedCardTitle(product, locale) {
  const title = reviewedOffers[product?.id]?.[locale]?.title;
  if (!title || product.isPublished !== true || !matchesReviewedLocale(product, locale)) return product;
  return { ...product, reviewedCardTitle: { [locale]: title } };
}

export function applyListingEditorial(product, locale) {
  if (!product || !Object.hasOwn(watchDetail, locale) || product.isPublished !== true) return product;
  const review = reviewedOffers[product.id]?.[locale];
  if (review) {
    if (!matchesReviewedLocale(product, locale)) return product;
    return {
      ...product,
      [`productTitle_${locale}`]: review.title,
      [`shortDescription_${locale}`]: review.introduction,
      [`metaTitle_${locale}`]: review.metaTitle,
      [`metaDescription_${locale}`]: review.metaDescription,
      reviewedBuyingNote: review.detail,
    };
  }
  const hasShort = productLocalizedText(product, 'shortDescription', locale);
  const hasMeta = productLocalizedText(product, 'metaDescription', locale);
  if (hasShort || hasMeta || !productLocalizedText(product, 'productTitle', locale)) return product;
  const excerpt = sellerExcerpt(product, locale);
  if (!excerpt) return product;
  return { ...product, [`shortDescription_${locale}`]: excerpt };
}
