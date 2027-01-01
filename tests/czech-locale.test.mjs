import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_LOCALE, PRODUCT_SOURCE_LOCALE, SUPPORTED_LOCALES, normalizeLocale, localizedValue } from '../src/lib/locales.js';
import { localizedMetadata } from '../src/lib/seo.js';
import { sitemapUrlsetXml } from '../src/lib/sitemapXml.js';
import { mergeCatalogTranslations } from '../src/lib/catalogTranslations.js';
import { selectShopResults } from '../src/lib/shopSearch.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Czech language tags remain distinct from the country and existing defaults', () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['de', 'en', 'cs', 'fr', 'es']);
  assert.equal(DEFAULT_LOCALE, 'de');
  assert.equal(PRODUCT_SOURCE_LOCALE, 'en');
  assert.equal(normalizeLocale('cs-CZ'), 'cs');
  assert.equal(normalizeLocale('cs_CZ'), 'cs');
  assert.equal(normalizeLocale('cz', null), null);
  assert.equal(normalizeLocale('fr'), 'fr');
});

test('German canonical stays unprefixed and links to all translated versions', () => {
  const metadata = localizedMetadata({ locale: 'de', path: 'shop', title: 'Uhren', description: 'Luxusuhren' });
  assert.deepEqual(metadata.alternates, { canonical: '/shop', languages: {de:'/shop', en:'/en/shop', cs:'/cs/shop', fr:'/fr/shop', es:'/es/shop', 'x-default':'/shop'} });
  assert.equal(metadata.openGraph.locale, 'de_DE');
  assert.equal(metadata.openGraph.url, '/shop');
  assert.deepEqual(metadata.openGraph.alternateLocale, ['en_US', 'cs_CZ', 'fr_FR', 'es_ES']);
  const fontCss = read('src/fonts/poppins.css');
  for (const weight of [400, 500, 600, 700]) {
    const face = fontCss.split('@font-face').find((block) => block.includes(`/latin-ext-${weight}.`));
    assert.match(face, /unicode-range: U\+0100-02BA/, `Czech diacritics at weight ${weight}`);
    const [, fontPath] = face.match(/url\((\/fonts\/[^)]+\.woff2)\)/);
    assert.equal(readFileSync(new URL(`../public${fontPath}`, import.meta.url)).toString('ascii', 0, 4), 'wOF2');
  }
  const xml = sitemapUrlsetXml([{ path: 'product/watch', locales: ['en', 'cs'] }]);
  assert.doesNotMatch(xml, /<loc>|hreflang/);
});

test('existing catalog translation rows normalize and select Czech copy', () => {
  const translations = mergeCatalogTranslations('product', [
    { entity_id: 'watch', field_name: 'name', locale: 'cs-CZ', value: 'Hodinky s modrým ciferníkem' },
    { entity_id: 'watch', field_name: 'description', locale: 'cs', value: '<p>Ocelové pouzdro.</p>' },
    { entity_id: 'watch', field_name: 'name', locale: 'en', value: 'Blue dial watch' },
  ]);
  assert.equal(localizedValue(translations.watch, 'productTitle', 'cs'), 'Hodinky s modrým ciferníkem');
  assert.equal(localizedValue(translations.watch, 'productDescription', 'cs'), '<p>Ocelové pouzdro.</p>');
  assert.equal(localizedValue(translations.watch, 'productTitle', 'en'), 'Blue dial watch');
});

test('shop search and sorting use Czech title and description without translated attributes', () => {
  const products = [
    { id: 'a', isPublished: true, productTitle: 'Zulu', productTitle_cs: 'Anděl', productDescription_cs: 'Modrý ciferník' },
    { id: 'b', isPublished: true, productTitle: 'Alpha', productTitle_cs: 'Žluté hodinky' },
  ];
  assert.equal(selectShopResults(products, { query: 'modry cifernik', locale: 'cs' }).items[0].id, 'a');
  assert.deepEqual(selectShopResults(products, { locale: 'cs', sort: 'name_asc' }).items.map(({ id }) => id), ['a', 'b']);
});
