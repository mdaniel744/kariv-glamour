const missing = /^(?:n\s*[/.]?\s*a\.?|n\.?\s*d\.?|none|null|unknown|not (?:available|applicable|specified|known)|unbekannt|nicht (?:angegeben|bekannt|verfügbar)|keine angabe|k\.?\s*a\.?|neuvedeno|tbd|[?—–-]+)$/iu;

export function listingAttribute(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? String(value) : '';
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  return missing.test(clean) ? '' : clean;
}

const grades = [
  ['New', 'Neu', 'Nové', 'NewCondition'],
  ['Unworn', 'Ungetragen', 'Nenošené'],
  ['Like new', 'Neuwertig', 'Jako nové', 'UsedCondition'],
  ['Excellent', 'Ausgezeichnet', 'Výborný', 'UsedCondition'],
  ['Very Good', 'Sehr gut', 'Velmi dobrý', 'UsedCondition'],
  ['Good', 'Gut', 'Dobrý', 'UsedCondition'],
  ['Fair', 'Akzeptabel', 'Uspokojivý', 'UsedCondition'],
  ['Used', 'Gebraucht', 'Použité', 'UsedCondition'],
  ['Refurbished', 'Generalüberholt', 'Repasované', 'RefurbishedCondition'],
  ['Vintage', 'Vintage', 'Vintage'],
];
const translated = {
  fr: ['Neuf', 'Jamais porté', 'Comme neuf', 'Excellent', 'Très bon', 'Bon', 'Acceptable', 'Occasion', 'Reconditionné', 'Vintage'],
  es: ['Nuevo', 'Sin estrenar', 'Como nuevo', 'Excelente', 'Muy bueno', 'Bueno', 'Aceptable', 'De segunda mano', 'Reacondicionado', 'Vintage'],
};
const byLabel = new Map(grades.flatMap(entry => entry.slice(0, 3).map(label => [label.toLowerCase(), entry])));
byLabel.set('pre-owned', byLabel.get('used'));
byLabel.set('preowned', byLabel.get('used'));
byLabel.set('überholt', byLabel.get('refurbished'));

// Prefer the seller's recorded wear grade. A merchant condition can supply the
// broader status, e.g. an unworn watch may be listed as used by its dealer.
function conditionEvidence(product) {
  const detail = listingAttribute(product.condition);
  const grade = byLabel.get(detail.toLowerCase());
  const merchant = byLabel.get(listingAttribute(product.merchantCondition).toLowerCase());
  if (merchant?.[3] && grade?.[3] && merchant[3] !== grade[3]) return { grade: merchant, schema: merchant[3] };
  return { grade: grade || (!detail && merchant), detail, schema: merchant?.[3] || grade?.[3] };
}

export function listingConditionLabel(product = {}, locale = 'de') {
  const { grade, detail } = conditionEvidence(product);
  if (grade && translated[locale]) return translated[locale][grades.indexOf(grade)];
  return grade?.[{ en: 0, de: 1, cs: 2 }[locale] ?? 0] || detail || '';
}

export function getProductCondition(product = {}) {
  const { schema } = conditionEvidence(product);
  return schema ? `https://schema.org/${schema}` : undefined;
}
