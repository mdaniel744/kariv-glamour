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
  const [opening, tail, extra] = html.split('<h2>Auf einen Blick</h2>');
  if (!tail || extra != null || !merchantPlainText(opening)) return product;
  const parts = tail.match(/^<ul>[\s\S]+?<\/ul><h2>Technische Daten<\/h2><table><tbody>(.+?)<\/tbody><\/table><h2>Häufige Fragen<\/h2>(.+?)<h2>Zum Weitervergleichen<\/h2><ul>((?:<li><a href="\/[a-z0-9/-]+">[^<]+<\/a><\/li>)+)<\/ul>\s*$/u);
  if (!parts || /<(?:a |img|video|iframe|script)/i.test(parts[1] + parts[2])) return product;
  const supplementalSpecs = [];
  for (const [, label, value] of parts[1].matchAll(/<tr><th>([^<]+)<\/th><td>([^<]+)<\/td><\/tr>/g)) {
    if (!Object.hasOwn(fields, label)) return product;
    if (label === 'Kaliber' || !product[fields[label]]) supplementalSpecs.push({ label, value: merchantPlainText(value) });
  }
  const text = merchantPlainText(opening);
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
