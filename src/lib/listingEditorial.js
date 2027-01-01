import { productListingFacts, productLocalizedText, merchantPlainText } from './productMerchant.js';
import { matchesReviewedLocale } from './listingEditorialEvidence.js';
import { laterListingTranslations } from '../data/laterListingTranslations.js';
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
import rolexFinalA from '../data/listing-editorial/rolexFinalA.js';
import rolexFinalB from '../data/listing-editorial/rolexFinalB.js';
import rolexFinalC from '../data/listing-editorial/rolexFinalC.js';
import omegaFinal from '../data/listing-editorial/omegaFinal.js';
import patekFinal from '../data/listing-editorial/patekFinal.js';
import cartierHublotFinal from '../data/listing-editorial/cartierHublotFinal.js';
import remainingDealerOffers from '../data/listing-editorial/remainingDealerOffers.js';
import laterDealerOffers from '../data/listing-editorial/laterDealerOffers.js';

const reviewedOffers = {
  ...milgauss, ...moonwatch, ...specialist, ...chronographs, ...cartier, ...preowned, ...mixedFirstEditions,
  ...rolexDealerOffers, ...omegaDealerOffers, ...cartierDealerOffers, ...patekDealerOffers,
  ...independentSportWatches, ...breitlingHighlights, ...patekAdditionalOffers,
  ...cartierAdditionalOffers,
  ...rolexCollectorOffers, ...omegaCollectorOffers, ...cartierCollectorOffers, ...breitlingCollectorOffers,
  ...sportCollectorOffers, ...patekCollectorOffers, ...rolexConditionNotes, ...omegaConditionNotes,
  ...rolexReferenceOffers, ...omegaReferenceOffers, ...cartierReferenceOffers, ...breitlingReferenceOffers,
  ...sportReferenceOffers, ...patekReferenceOffers,
  ...rolexFinalA, ...rolexFinalB, ...rolexFinalC, ...omegaFinal, ...patekFinal,
  ...cartierHublotFinal, ...remainingDealerOffers, ...laterDealerOffers,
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

// These seller descriptions contain unrelated watch listings. Keep their raw
// fields intact and project a correction only for the matching source revision.
function reviewedSellerDescription(product, locale) {
  const translation = laterListingTranslations[product.id]?.[locale];
  if (translation && !merchantPlainText(product[`productDescription_${locale}`])) return { [locale]: translation };
  switch (product.id) {
    case '93a147b6-3226-4203-9b0b-97b69a337265':
      return { [locale]: '' };
    case '95ef78ec-3b2a-4e8f-94e8-3d2b46df42e9': {
      if (locale !== 'en') return;
      const description = product.productDescription_en;
      const nextListing = description.indexOf("<p>Unworn<br>LONGINES Men's Wristwatch<br>Flagship Automatic Moonphase 38.5mm<br>Ref. L4.815.4.52.2");
      if (nextListing > 0) return { en: description.slice(0, nextListing) };
      return;
    }
    case 'ec0ba229-942f-41dd-8585-9b14e851f112':
      if (locale === 'en') return { en: product.productDescription };
  }
}

// A changed listing may contain an older translation for a different watch.
// Consumers should use current structured facts when the review no longer applies.
export function hasListingReview(product, locale) {
  return Boolean(reviewedOffers[product?.id]?.[locale]);
}

export function applyListingEditorial(product, locale) {
  if (!product || !Object.hasOwn(watchDetail, locale) || product.isPublished !== true) return product;
  const review = reviewedOffers[product.id]?.[locale];
  if (review && matchesReviewedLocale(product, locale)) {
    const sellerDescription = reviewedSellerDescription(product, locale);
    return {
      ...product,
      [`productTitle_${locale}`]: review.title,
      [`shortDescription_${locale}`]: review.introduction,
      [`metaTitle_${locale}`]: review.metaTitle,
      [`metaDescription_${locale}`]: review.metaDescription,
      reviewedBuyingNote: review.detail,
      ...(sellerDescription && { reviewedSellerDescription: sellerDescription }),
    };
  }
  const hasShort = productLocalizedText(product, 'shortDescription', locale);
  if (hasShort) return product;
  // A stale review may have corrected an error in the old seller prose.
  // For these rows use only the current structured facts as the fallback.
  const canQuoteSeller = !review && productLocalizedText(product, 'productTitle', locale)
    && !productLocalizedText(product, 'metaDescription', locale);
  const excerpt = (canQuoteSeller && sellerExcerpt(product, locale)) || productListingFacts(product, locale);
  if (!excerpt) return product;
  return { ...product, [`shortDescription_${locale}`]: excerpt };
}

export { dealerNarrative } from './dealerNarrative.js';
