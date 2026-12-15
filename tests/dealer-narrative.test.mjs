import test from 'node:test';
import assert from 'node:assert/strict';
import { dealerNarrative } from '../src/lib/dealerNarrative.js';
import { localizedHref } from '../src/lib/localizedHref.js';

const opening = '<p>Ich habe das alte Band aufgehoben.</p>';
const body = opening + '<h2>Auf einen Blick</h2><ul><li>Stahl</li></ul><h2>Technische Daten</h2>'
  + '<table><tbody><tr><th>Kaliber</th><td>321</td></tr></tbody></table><h2>Häufige Fragen</h2>'
  + '<h3>Wo sind Gebrauchsspuren zu sehen?</h3><p>Kratzer bei vier Uhr.</p>'
  + '<h2>Zum Weitervergleichen</h2><ul><li><a href="/omega/speedmaster">Speedmaster</a></li></ul>';
const row = { isPublished: true, productDescription_de: body, shortDescription_de: 'Gehäuse aus Stahl' };

test('the old export keeps the author, condition, calibre and comparison link without duplicate tables', () => {
  const view = dealerNarrative(row, 'de');
  assert.equal(view.productDescription_de, opening);
  assert.deepEqual(view.supplementalSpecs, [{ label: 'Kaliber', value: '321' }]);
  assert.deepEqual(view.dealerNotes, ['Kratzer bei vier Uhr.']);
  assert.equal(view.comparisonLinks[0].path, '/omega/speedmaster');
  assert.equal(view.hideRepeatedSummary, true);
  assert.equal(row.productDescription_de, body);
});
test('custom, amended, corrected or non-German descriptions pass through', () => {
  for (const product of [{ ...row, productDescription_de: opening }, { ...row, productDescription_de: body + '<p>Neu</p>' },
    { ...row, reviewedSellerDescription: { de: '' } }, { ...row, isPublished: false }]) {
    assert.equal(dealerNarrative(product, 'de'), product);
  }
  assert.equal(dealerNarrative(row, 'en'), row);
});
test('retired contact URLs and broken punctuation are never internal links', () => {
  assert.equal(localizedHref('/de/mailto:info@24kariv.com'), 'mailto:info@24kariv.com');
  assert.equal(localizedHref('/&'), '#');
  assert.equal(localizedHref('https://www.24kariv.com/$'), '#');
});

test('an imported aside is removed only when the dealer already stated the same fact', () => {
  const aside = '<p>Die Schließe beschreibt er als Roségold.</p>';
  const lead = '<p>Am Band sitzt eine Roségoldschließe.</p>';
  const render = intro => dealerNarrative({ ...row, productDescription_de: body.replace(opening, intro + aside) }, 'de');
  assert.equal(render(lead).productDescription_de, lead);
  const repeated = body.replace(opening, lead + aside).replace('<h2>Häufige Fragen</h2>',
    '<h2>Häufige Fragen</h2><h3>Welches Band oder welche Schließe gehört dazu?</h3>' + aside);
  assert.deepEqual(dealerNarrative({ ...row, productDescription_de: repeated }, 'de').dealerNotes, ['Kratzer bei vier Uhr.']);
  assert.equal(render(opening).productDescription_de, opening + aside);
});
