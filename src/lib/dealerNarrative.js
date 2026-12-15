import { merchantPlainText } from './productMerchant.js';

const fields = {
  Marke: 'brand', Modell: 'model', Modellreferenz: 'referenceNumber',
  Gehäusemaß: 'caseDiameter', Gehäusematerial: 'caseMaterial', Zifferblatt: 'dialColor',
  Werktyp: 'movementType', Armband: 'braceletMaterial', Uhrglas: 'crystalType',
  Kaliber: 'calibre',
};

const observations = new Set([
  'Welches Zubehör gehört zum Angebot?', 'Welches Band oder welche Schließe gehört dazu?',
  'Wo sind Gebrauchsspuren zu sehen?', 'Was ist über Wartung oder Aufarbeitung bekannt?',
  'Was ist beim Vergleich mit der Serienausführung wichtig?',
]);

// Only unpack our former four-block German export. Leave bespoke seller HTML,
// later edits and reviewed corrections untouched. Never mutate the stored text.
export function dealerNarrative(product, locale) {
  if (locale !== 'de' || !product?.isPublished || product.reviewedSellerDescription?.de != null) return product;
  const html = product.productDescription_de;
  if (typeof html !== 'string') return product;
  const [original, tail, extra] = html.split('<h2>Auf einen Blick</h2>');
  if (!tail || extra != null || !merchantPlainText(original)) return product;
  // Three old edit notes repeated an observation in the first-person account.
  // Only remove the exact duplicate when the original evidence is still there.
  let opening = original;
  if (original.includes('sitzt eine Roségoldschließe.')) {
    opening = opening.replace(/<p>Die Schließe beschreibt er als Roségold\.<\/p>$/u, '');
  }
  if (original.includes('Bei der Revision habe ich')) {
    opening = opening.replace(/<p>Die Uhr wurde laut ursprünglicher Beschreibung revidiert\.<\/p>$/u, '');
  }
  if (original.includes('Zubehör oder zusätzliche Bandglieder sind nicht dabei.')) {
    opening = opening.replace(' Zubehör oder weitere Glieder liegen laut ursprünglicher Beschreibung nicht bei.</p>', '</p>');
  }
  const parts = tail.match(/^<ul>[\s\S]+?<\/ul><h2>Technische Daten<\/h2><table><tbody>(.+?)<\/tbody><\/table><h2>Häufige Fragen<\/h2>(.+?)<h2>Zum Weitervergleichen<\/h2><ul>((?:<li><a href="\/[a-z0-9/-]+">[^<]+<\/a><\/li>)+)<\/ul>\s*$/u);
  if (!parts || /<(?:a |img|video|iframe|script)/i.test(parts[1] + parts[2])) return product;
  const supplementalSpecs = [];
  for (const [, label, value] of parts[1].matchAll(/<tr><th>([^<]+)<\/th><td>([^<]+)<\/td><\/tr>/g)) {
    if (!Object.hasOwn(fields, label)) return product;
    if (label === 'Kaliber' || !product[fields[label]]) supplementalSpecs.push({ label, value: merchantPlainText(value) });
  }
  // Use the pre-edit text for deduplication so a removed sentence cannot
  // reappear through its copy in the old FAQ or short description.
  const text = merchantPlainText(original);
  const notes = new Set();
  for (const [, question, answer] of parts[2].matchAll(/<h3>([^<]+)<\/h3><p>([^<]+)<\/p>/gu)) {
    const note = merchantPlainText(answer);
    if (observations.has(question) && note && !text.includes(note) && !note.startsWith('Ausgestattet ist die Uhr mit einem ')) notes.add(note);
  }
  const links = Array.from(parts[3].matchAll(/href="(\/[a-z0-9/-]+)">([^<]+)</g),
    ([, path, label]) => ({ path, label: merchantPlainText(label) })).filter(link => !link.path.includes('//'));
  const short = merchantPlainText(product.shortDescription_de);
  return {
    ...product, productDescription_de: opening, supplementalSpecs,
    ...(product.productDescription === html ? { productDescription: opening } : {}),
    dealerNotes: [...notes], comparisonLinks: links,
    hideRepeatedSummary: short.startsWith('Gehäuse aus ') || text.includes(short),
  };
}
