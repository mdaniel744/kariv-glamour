import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCatalogTranslations, loadCatalogTranslations } from '../src/lib/catalogTranslations.js';

const row = { entity_id: 'watch', field_name: 'name', locale: 'en', value: 'Dashboard English' };

test('brand search metadata honors newer ECOM edits in the requested language', () => {
  const rows = [
    { ...row, field_name: 'meta_title', value: 'Brand guide' },
    { ...row, field_name: 'meta_description', value: 'Compare dealer listings', updated_at: '2026-12-01' },
    { ...row, field_name: 'seoDescription', value: 'Earlier copy', updated_at: '2026-01-01' },
  ];
  assert.deepEqual(mergeCatalogTranslations('brand', rows).watch, {
    seoTitle_en: 'Brand guide', seoDescription_en: 'Compare dealer listings',
  });
});

test('legacy duplicate fields prefer dashboard names independent of database return order', () => {
  const rows = [row, { ...row, field_name: 'productTitle', value: 'Old base copy' }];
  assert.deepEqual(mergeCatalogTranslations('product', rows), { watch: { productTitle_en: 'Dashboard English' } });
  assert.deepEqual(mergeCatalogTranslations('product', rows.toReversed()), mergeCatalogTranslations('product', rows));
});

test('a newer storefront editor translation still overrides an older dashboard translation', () => {
  assert.equal(mergeCatalogTranslations('product', [
    { ...row, updated_at: '2026-09-09' },
    { ...row, field_name: 'productTitle', value: 'Latest edit', updated_at: '2026-09-10' },
  ]).watch.productTitle_en, 'Latest edit');
});

test('blank values do not erase saved translations and regional locale codes normalize', () => {
  const translations = mergeCatalogTranslations('product', [
    { ...row, locale: 'en-GB' },
    { ...row, locale: 'de_DE', value: 'Deutscher Titel' },
    { ...row, locale: 'DE', value: '  ', updated_at: '2099-01-01' },
    { ...row, locale: 'fr-FR', value: 'Montre' },
    { ...row, locale: 'es_ES', value: 'Reloj' },
    { ...row, locale: 'cz', value: 'Hodinky' },
    { ...row, locale: 'ru', value: 'Unpublished locale' },
    { ...row, field_name: 'description', locale: 'de', value: '<p>Beschreibung mit <strong>Details</strong>.</p>' },
  ]);
  assert.deepEqual(translations.watch, {
    productTitle_en: 'Dashboard English', productTitle_de: 'Deutscher Titel',
    productTitle_fr: 'Montre', productTitle_es: 'Reloj', productTitle_cs: 'Hodinky',
    productDescription_de: '<p>Beschreibung mit <strong>Details</strong>.</p>',
  });
});

test('empty reads need no network and database errors are surfaced to the caller', async () => {
  assert.deepEqual(await loadCatalogTranslations(null, 'store', 'product', ['watch']), {});
  assert.deepEqual(await loadCatalogTranslations({}, 'store', 'product', []), {});
  const error = new Error('Temporary translation error');
  const query = {
    select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; },
    range() { return Promise.resolve({ error }); },
  };
  await assert.rejects(loadCatalogTranslations({ from: () => query }, 'store', 'product', ['watch']), error);
});

test('translation pagination reads past short pages without a total count', async () => {
  const offsets = [];
  const rows = [
    { ...row, locale: 'cs', value: 'Český název' },
    { ...row, locale: 'cs', field_name: 'description', value: 'Český popis' },
  ];
  const query = {
    select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; },
    range(offset) { offsets.push(offset); return Promise.resolve({ data: rows.slice(offset, offset + 1), count: null }); },
  };
  const result = await loadCatalogTranslations({ from: () => query }, 'store', 'product', ['watch']);
  assert.deepEqual(result.watch, { productTitle_cs: 'Český název', productDescription_cs: 'Český popis' });
  assert.deepEqual(offsets, [0, 1, 2]);
});

test('dashboard short descriptions and SEO fields map to the storefront names in both target languages', () => {
  for (const locale of ['de', 'cs']) {
    const fields = { short_description: 'shortDescription', meta_title: 'metaTitle', meta_description: 'metaDescription' };
    const rows = Object.keys(fields).map((field_name) => ({ ...row, locale, field_name, value: `${locale} ${field_name}` }));
    const result = mergeCatalogTranslations('product', rows).watch;
    for (const [source, target] of Object.entries(fields)) assert.equal(result[`${target}_${locale}`], `${locale} ${source}`);
  }
});
