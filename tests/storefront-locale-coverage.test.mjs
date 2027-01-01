import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (lang, ns) => JSON.parse(readFileSync(new URL('../src/locales/' + lang + '/' + ns + '.json', import.meta.url), 'utf8'));
const namespaces = ['navigation', 'common', 'products', 'filters', 'brandComponents', 'admin'];
const variables = (text) => (text.match(/\{\{[^{}]+\}\}/g) || []).sort();

function compare(base, copy, path) {
  if (typeof base === 'string') {
    assert.equal(typeof copy, 'string', path);
    assert.ok(copy.trim() && !copy.includes('\uFFFD'), path);
    assert.deepEqual(variables(copy), variables(base), path);
    return;
  }
  assert.equal(Array.isArray(base), Array.isArray(copy), path);
  assert.deepEqual(Object.keys(copy).sort(), Object.keys(base).sort(), path);
  for (const [key, value] of Object.entries(base)) compare(value, copy[key], path + '.' + key);
}

for (const [lang, invoice, destination] of [
  ['en', /invoice/i, /Germany/], ['cs', /faktur/i, /Německ/],
  ['fr', /facture/i, /Allemagne/], ['es', /factura/i, /Alemania/],
]) {
  test(lang + ' contains all German UI keys, arrays and interpolation variables', () => {
    for (const ns of namespaces) compare(read('de', ns), read(lang, ns), lang + '.' + ns);
    const { components, pages, seo } = read(lang, 'common');
    assert.notEqual(components.hero.slide1.description, read('de', 'common').components.hero.slide1.description);
    for (const [page, meta] of Object.entries(seo)) {
      assert.notEqual(meta.description, read('de', 'common').seo[page].description, page);
    }
    assert.match(pages.checkout.invoice.method, invoice);
    assert.match(pages.checkout.invoice.method, destination);
    assert.match(pages.checkout.invoice.payment, /24/);
    assert.match(pages.checkout.invoice.binding, /\{\{seller\}\}/);
    assert.match(pages.buyerProtection.howItWorks.steps[2].text, invoice);
    assert.match(pages.buyerProtection.faq.items[0].a, invoice);
    assert.ok(pages.customerService.marketplaceFaqs.some(({a}) => a.includes(pages.checkout.submitPaidOrder)));
  });
}
