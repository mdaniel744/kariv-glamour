import { attributeLabel } from './attributeLabels.js';
import { listingAttribute, listingConditionLabel } from './productCondition.js';
import { merchantPlainText, productListingFacts } from './productMerchant.js';
import { applyListingEditorial, dealerNarrative, hasListingReview } from './listingEditorial.js';
import { SUPPORTED_LOCALES } from './locales.js';

// Watch families are names, not prose. Use only names present in the listing,
// never infer a movement, condition or edition from a reference number.
const families = [
  'Royal Oak Offshore', 'Royal Oak Concept', 'Royal Oak', 'Code 11.59', 'Millenary',
  'Superocean Heritage', 'Superocean', 'Super Avenger', 'Top Time', 'Super Chronomat', 'Chronomat',
  'Super AVI', 'Classic AVI', 'Navitimer Premier', 'Navitimer', 'Lady Premier', 'Premier', 'Aerospace', 'Avenger', 'Endurance Pro',
  'Santos de Cartier', 'Santos', 'Panthère de Cartier', 'La Panthère', 'Panthère', 'Ballon Bleu', 'Ballon Blanc',
  'Baignoire', 'Rotonde de Cartier', 'Pasha de Cartier', 'Pasha', 'Tortue', 'Crash', 'Coussin de Cartier', 'Coussin',
  'Tank Must', 'Tank Basculante', 'Tank Louis Cartier', 'Tank Solo', 'Tank Américaine', 'Tank Française', 'Tank Cintrée',
  'Tank Vermeil', 'Tank MC', 'Tank', 'Cartier Privé', 'Clé de Cartier',
  'Spirit of Big Bang', 'Big Bang', 'Classic Fusion', 'Square Bang',
  'Submariner No-Date', 'Submariner Date', 'Submariner', 'GMT-Master II', 'GMT-Master', 'Day-Date', 'Yacht-Master II',
  'Yacht-Master', 'Oyster Perpetual', 'Lady-Datejust', 'Datejust', 'Sea-Dweller', 'Deepsea',
  'Explorer II', 'Explorer', 'Sky-Dweller', 'Land-Dweller', 'Air-King', 'Cosmograph Daytona', 'Daytona', 'Milgauss',
  'Perpetual 1908', '1908', 'Oysterdate Precision', 'Cellini',
  'Speedmaster Professional', 'Speedmaster Moonwatch', 'Speedmaster Dark Side of the Moon', 'Speedmaster Chronoscope',
  'Speedmaster', 'Seamaster Diver 300M', 'Seamaster Aqua Terra', 'Seamaster Planet Ocean', 'Seamaster Ultra Deep',
  'Seamaster Railmaster', 'Seamaster 300', 'Seamaster', 'De Ville', 'Ladymatic', 'Constellation',
  'Twenty~4', 'Aquanaut Travel Time', 'Aquanaut Luce', 'Aquanaut', 'Nautilus Travel Time', 'Nautilus', 'Golden Ellipse',
  'Calatrava', 'Cubitus', 'World Time', 'Travel Time', 'Gondolo', 'Grand Complications', 'Complications',
  'Black Bay', 'Pelagos FXD', 'Pelagos', 'Royal', 'Ranger', 'Heritage Chrono', 'Tudor 1926', 'North Flag',
  'Octo Finissimo', 'Octo Roma', 'Octo', 'Serpenti', 'Bvlgari Bvlgari', 'Diagono',
  'Evolution 9', 'Heritage', 'Elegance', 'Sport', 'Spring Drive',
  'Reverso', 'Master Ultra Thin', 'Master Control', 'Master Compressor', 'Polaris', 'Duomètre', 'Rendez-Vous',
  'Portugieser', 'Ingenieur', 'Portofino', 'Aquatimer', 'Da Vinci', 'Big Pilot', 'Pilot’s Watch',
  'Carrera', 'Monaco', 'Aquaracer', 'Autavia', 'Formula 1', 'Link', 'Luminor Marina', 'Luminor', 'Radiomir',
  'Submersible', 'Laureato', 'Gyromatic', '1966', 'Bridges',
];
const words = value => merchantPlainText(value).normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const modelNames = families.map(name => [words(name), name]);

function identity(product) {
  const brand = merchantPlainText(product.brand);
  const reference = listingAttribute(product.referenceNumber);
  const raw = product.productTitle_de || product.productTitle || '';
  const title = ' ' + words(raw) + ' ';
  // A model or named collection supplied by the dealer takes precedence.
  const model = listingAttribute(product.model) || listingAttribute(product.collectionRouteName)
    || listingAttribute(product.collection) || modelNames.find(([key]) => title.includes(' ' + key + ' '))?.[1] || '';
  const parts = [brand];
  if (model && !words(brand).includes(words(model))) {
    if (words(model).startsWith(words(brand) + ' ')) parts.length = 0;
    parts.push(model);
  }
  if (reference && !(' ' + words(parts.join(' ')) + ' ').includes(' ' + words(reference) + ' ')) parts.push(reference);
  return parts.filter(Boolean).join(' ') || merchantPlainText(raw);
}

// The adjective agrees with “esfera” in Spanish. Only use known dial
// colours in a headline, where a raw dealer value could be in German.
const dialColours = {
  Black: ['noir', 'negra'], White: ['blanc', 'blanca'], Silver: ['argenté', 'plateada'],
  Gray: ['gris', 'gris'], Green: ['vert', 'verde'], Blue: ['bleu', 'azul'],
  Yellow: ['jaune', 'amarilla'], Red: ['rouge', 'roja'], Brown: ['brun', 'marrón'],
  Pink: ['rose', 'rosa'], Turquoise: ['turquoise', 'turquesa'], Gold: ['doré', 'dorada'],
  Champagne: ['champagne', 'champán'], Violet: ['violet', 'violeta'], Bronze: ['bronze', 'bronce'],
  Orange: ['orange', 'naranja'], 'Mother of Pearl': ['en nacre', 'de nácar'],
  Anthracite: ['anthracite', 'antracita'], Meteorite: ['en météorite', 'de meteorito'],
  Skeleton: ['squelette', 'esqueletizada'], Burgundy: ['bordeaux', 'burdeos'],
  Multicolor: ['multicolore', 'multicolor'], Beige: ['beige', 'beige'],
};

function translatedDial(product, locale) {
  if (locale !== 'es' && locale !== 'fr') return '';
  const key = attributeLabel(listingAttribute(product.dialColor), 'en');
  if (!Object.hasOwn(dialColours, key)) return '';
  return locale === 'fr' ? 'cadran ' + dialColours[key][0] : 'esfera ' + dialColours[key][1];
}

function fallbackTitle(product, locale) {
  const name = identity(product);
  const dial = translatedDial(product, locale);
  return dial ? name + ' · ' + dial : name;
}

const languageClues = {
  en: /\b(?:the|this|watch|watches|case|dial|movement|bracelet|strap|box|papers|condition|with|without|steel|pre-owned)\b/i,
  cs: /(?:hodink|ciferník|číselník|pouzdr|krabičk|doklad|ocel|řemín|náram|prodej|výrob|[čřěůšž])/iu,
  fr: /\b(?:cette|montre|montres|boîtier|cadran|avec|sans|acier|mouvement|coffret|papiers|une|les)\b/iu,
  es: /\b(?:este|reloj|relojes|caja|esfera|con|sin|acero|correa|movimiento|estuche|vendedor|los|las)\b/iu,
};
const unfitForTranslation = /(?:\b(?:Zifferblatt|Edelstahl|Gehäuse|Armband|Gebrauchsspuren|Händler|Baujahr|Verfügbarkeit|Lieferumfang|Verkäufer|Unverbindlich|neuwertig|gebraucht|Uhren?|Armbanduhr|Zustand|Herrenuhr|Damenuhr|ohne|Gelbgold|Weißgold|Uhrwerk)\b|lorem ipsum|https?:\/\/|@)/iu;
const oldCommerceCopy = /(?:paypal|bitcoin|crypto|krypto|ship(?:ping)? worldwide|worldwide shipping|credit cards?|payment method|zahlung|bank transfer|platba|doprava zdarma|doručení po celém|virement|transferencia bancaria)/iu;

function savedBody(product, locale) {
  const field = 'productDescription_' + locale;
  const html = product.reviewedSellerDescription?.[locale] ?? product[field]
    ?? (product.sourceLocale === locale ? product.productDescription : '');
  const text = merchantPlainText(html);
  if (!text || unfitForTranslation.test(text) || oldCommerceCopy.test(text) || !languageClues[locale].test(text)) return '';
  // Imported descriptions may link to a long-retired storefront or another
  // dealer's offer. The gallery, purchase section and discovery links supply
  // current, independently verified destinations.
  return html.replace(/<\/?a\b[^>]*>/giu, '');
}

// Build readable, local-language editions from actual listing evidence when
// the dealer has supplied no suitable translation. No guessed box, service,
// warranty, shipping or model history. Keep the original inventory immutable.
const text = {
  en: {
    offer: (name, seller) => seller ? `${seller} offers this ${name}.` : `Watch details for the ${name}.`,
    year: year => `Year of production: ${year}.`, condition: grade => `Listed condition: ${grade}.`,
    size: size => `Case size: ${size}.`, material: value => `Case material: ${value}.`,
    dial: value => `Dial: ${value}.`, movement: value => `Movement: ${value}.`,
    band: value => `Strap or bracelet: ${value}.`,
    box: ['Sold without a box.', 'A box is included.'], papers: ['Sold without papers.', 'Papers are included.'],
    both: ['The watch comes without a box or papers.', 'The watch comes with a box and papers.'],
    mixed: ['Papers are included, but there is no box.', 'The box is included, but there are no papers.'],
  },
  cs: {
    offer: (name, seller) => seller ? `Hodinky ${name} nabízí ${seller}.` : `Podrobnosti o hodinkách ${name}.`,
    year: year => `Rok výroby: ${year}.`, condition: grade => `Stav podle prodejce: ${grade}.`,
    size: size => `Rozměry pouzdra: ${size}.`, material: value => `Materiál pouzdra: ${value}.`,
    dial: value => `Ciferník: ${value}.`, movement: value => `Strojek: ${value}.`,
    band: value => `Materiál řemínku nebo náramku: ${value}.`,
    box: ['Bez krabičky.', 'Krabička je součástí nabídky.'], papers: ['Bez dokladů.', 'Doklady jsou součástí nabídky.'],
    both: ['Hodinky se prodávají bez krabičky a dokladů.', 'Součástí nabídky je krabička i doklady.'],
    mixed: ['Součástí nabídky jsou doklady, krabička chybí.', 'Součástí nabídky je krabička, doklady chybí.'],
  },
  fr: {
    offer: (name, seller) => (seller ? seller + ' propose cette montre ' : 'Détails de la montre ') + name.replace(' · cadran ', ' à cadran ') + '.',
    year: year => `Année de fabrication : ${year}.`, condition: grade => `État indiqué par le vendeur : ${grade}.`,
    size: size => `Le boîtier mesure ${size}.`, material: value => `Matériau du boîtier : ${value}.`,
    dial: value => `Cadran : ${value}.`, movement: value => `Mouvement : ${value}.`,
    band: value => `Bracelet : ${value}.`,
    box: ['La montre est vendue sans coffret.', 'Le coffret est inclus.'], papers: ['La montre est vendue sans papiers.', 'Les papiers sont inclus.'],
    both: ['La montre est vendue sans coffret ni papiers.', 'La montre est livrée avec son coffret et ses papiers.'],
    mixed: ['Les papiers sont inclus, mais pas le coffret.', 'Le coffret est inclus, mais pas les papiers.'],
  },
  es: {
    offer: (name, seller) => (seller ? seller + ' ofrece este reloj ' : 'Detalles del reloj ') + name.replace(' · esfera ', ' con esfera ') + '.',
    year: year => `Año de fabricación: ${year}.`, condition: grade => `Estado indicado por el vendedor: ${grade}.`,
    size: size => `La caja mide ${size}.`, material: value => `Material de la caja: ${value}.`,
    dial: value => `Esfera: ${value}.`, movement: value => `Movimiento: ${value}.`,
    band: value => `Material de la correa o el brazalete: ${value}.`,
    box: ['Se vende sin estuche.', 'Incluye estuche.'], papers: ['Se vende sin documentación.', 'Incluye documentación.'],
    both: ['El reloj se vende sin estuche ni documentación.', 'El reloj se entrega con estuche y documentación.'],
    mixed: ['Incluye documentación, pero no estuche.', 'Se entrega con estuche y sin documentación.'],
  },
};

function accessories(product, copy) {
  const { boxIncluded: box, papersIncluded: papers } = product;
  if (typeof box === 'boolean' && typeof papers === 'boolean') return (box === papers ? copy.both : copy.mixed)[Number(box)];
  if (typeof box === 'boolean') return copy.box[Number(box)];
  if (typeof papers === 'boolean') return copy.papers[Number(papers)];
  return '';
}

function describe(product, locale, name) {
  const copy = text[locale];
  const year = listingAttribute(product.yearOfProduction);
  const size = listingAttribute(product.caseDiameter);
  const condition = listingConditionLabel(product, locale);
  const facts = [];
  if (/^(?:1[5-9]|20)\d{2}$/u.test(year)) facts.push(copy.year(year));
  if (/^\d+(?:[.,]\d+)?(?:\s*[x×]\s*[1-9]\d*(?:[.,]\d+)?)?\s*mm$/iu.test(size)) {
    facts.push(copy.size(size.replace(/(\d)[.,](?=\d)/g, locale === 'en' ? '$1.' : '$1,').replace(/\s*x\s*/i, ' × ')));
  }
  if (condition) facts.push(copy.condition(condition.toLocaleLowerCase(locale)));
  const details = [];
  const technical = {};
  for (const [field, key] of [['caseMaterial', 'material'], ['dialColor', 'dial'], ['movementType', 'movement'], ['braceletMaterial', 'band']]) {
    const value = listingAttribute(product[field]);
    if (value && /\p{L}/u.test(value) && !/\d\s*(?:mm|atm)\b/i.test(value)) {
      technical[key] = attributeLabel(value, locale).toLocaleLowerCase(locale);
    }
  }
  const { material, movement, band, dial } = technical;
  if (locale === 'fr' || locale === 'es') {
    const french = locale === 'fr';
    const movementName = ({
      fr: { quartz: 'à quartz', 'remontage manuel': 'à remontage manuel' },
      es: { cuarzo: 'de cuarzo', 'cuerda manual': 'de cuerda manual' },
    })[locale][movement] || movement;
    if (material && movementName) {
      details.push(french
        ? 'Le boîtier en ' + material + ' abrite un mouvement ' + movementName + '.'
        : 'La caja de ' + material + ' alberga un movimiento ' + movementName + '.');
    } else if (material) details.push(copy.material(material));
    else if (movement) details.push(copy.movement(movement));
    const localDial = translatedDial(product, locale);
    if (localDial && band) {
      details.push(french
        ? 'La montre associe un ' + localDial + ' à un bracelet en ' + band + '.'
        : 'El reloj combina una ' + localDial + ' con una correa de ' + band + '.');
    } else {
      if (dial && (!localDial || !name.includes(localDial))) details.push(copy.dial(dial));
      if (band) details.push(copy.band(band));
    }
  } else {
    for (const [key, value] of Object.entries(technical)) details.push(copy[key](value));
  }
  const kit = accessories(product, copy);
  if (kit) details.push(kit);
  const intro = copy.offer(name, merchantPlainText(product.dealerName));
  return {
    summary: [intro, ...facts].join(' '),
    body: details.join(' ') || intro,
  };
}

function nonGermanTitle(product, locale) {
  const title = merchantPlainText(product['productTitle_' + locale] || (product.sourceLocale === locale ? product.productTitle : ''));
  return title && !unfitForTranslation.test(title) && !oldCommerceCopy.test(title) ? title : fallbackTitle(product, locale);
}

const localFields = ['productTitle', 'shortDescription', 'productDescription', 'metaTitle', 'metaDescription'];

// Called on the server *before* original source fields are discarded. Retain
// only final localized texts, never raw imported descriptions from other shops.
export function projectProductLanguages(original, result, detail = false) {
  for (const locale of SUPPORTED_LOCALES) {
    if (locale === 'de') continue;
    const edition = applyListingEditorial(original, locale);
    const stale = !edition.reviewedBuyingNote && hasListingReview(original, locale);
    const title = stale ? fallbackTitle(original, locale) : nonGermanTitle(edition, locale);
    result['productTitle_' + locale] = title;
    result.reviewedCardTitle[locale] = title;
    const { summary, body } = describe(original, locale, title);
    const note = edition.reviewedBuyingNote;
    result['shortDescription_' + locale] = note ? edition['shortDescription_' + locale] : summary;
    if (!detail) continue;
    result['productDescription_' + locale] = (!stale && savedBody(edition, locale)) || body;
    if (stale) continue;
    if (note) result['reviewedBuyingNote_' + locale] = note;
    const metaTitle = merchantPlainText(edition['metaTitle_' + locale]);
    const metaDescription = merchantPlainText(edition['metaDescription_' + locale]);
    if (metaTitle && !unfitForTranslation.test(metaTitle) && !oldCommerceCopy.test(metaTitle)) result['metaTitle_' + locale] = metaTitle;
    if (metaDescription && languageClues[locale].test(metaDescription) && !unfitForTranslation.test(metaDescription) && !oldCommerceCopy.test(metaDescription)) {
      result['metaDescription_' + locale] = metaDescription;
    }
  }
  return result;
}

export function productEdition(product, locale) {
  if (!product || !SUPPORTED_LOCALES.includes(locale)) return product;
  if (locale === 'de') return dealerNarrative(applyListingEditorial(product, locale), locale);
  const title = nonGermanTitle(product, locale);
  const { summary, body } = describe(product, locale, title);
  const display = {
    ...product,
    productTitle: title,
    shortDescription: product['shortDescription_' + locale] || summary,
    productDescription: product['productDescription_' + locale] || body,
    metaTitle: product['metaTitle_' + locale] || '',
    metaDescription: product['metaDescription_' + locale] || '',
    reviewedBuyingNote: product['reviewedBuyingNote_' + locale],
    reviewedSellerDescription: undefined,
  };
  for (const field of localFields) display[field + '_' + locale] = display[field];
  display.hideRepeatedSummary = merchantPlainText(display.productDescription) === merchantPlainText(display.shortDescription)
    || (!display.reviewedBuyingNote && display.productDescription === body && body === text[locale].offer(title, merchantPlainText(product.dealerName)));
  if (!display.metaDescription) display['metaDescription_' + locale] = display.shortDescription || productListingFacts(display, locale);
  return display;
}

// Limit hydration to the chosen language. Keep slug_de and the per-language
// titles for stable routes and language changes in saved baskets.
export function productForClient(display, locale) {
  const projected = { ...display };
  for (const lang of SUPPORTED_LOCALES) {
    delete projected['reviewedBuyingNote_' + lang];
    if (lang === locale) continue;
    for (const field of localFields.slice(1)) delete projected[field + '_' + lang];
  }
  return projected;
}
