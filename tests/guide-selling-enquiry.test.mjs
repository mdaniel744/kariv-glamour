import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexableGuideLocales } from '../src/lib/guideIndexing.js';
import { EDITORIAL_GUIDES } from '../src/lib/editorialGuides.js';
import { buildSellTradeEnquiry } from '../src/lib/sellTradeEnquiry.js';
import { validateContactForm } from '../src/lib/contactForm.js';
import { localizedMetadata } from '../src/lib/seo.js';

const locales = ['de', 'en', 'cs'];
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('CMS guide alternates need a title and body in the same language', () => {
  const record = { id: 'legacy', title: 'English title', content: 'English body', language: 'de',
    title_en: 'English title', content_en: 'English body', title_de: 'Titel', content_de: '', title_cs: 'Nadpis', content_cs: '  ' };
  const availableLocales = indexableGuideLocales(record);
  assert.deepEqual(availableLocales, ['en']);
  for (const locale of locales) {
    const metadata = localizedMetadata({ locale, path: 'guides/legacy', title: record.title,
      availableLocales, index: availableLocales.includes(locale) });
    assert.deepEqual(metadata.alternates.languages, { en: '/en/guides/legacy' });
    assert.equal(metadata.robots.index, locale === 'en');
  }
  assert.deepEqual(indexableGuideLocales({ ...record, content_cs: 'Český obsah' }), ['en', 'cs']);
  assert.deepEqual(indexableGuideLocales({ id: '123', title: 'Alt', content: 'Inhalt', language: 'de' }), ['de']);
  assert.deepEqual(indexableGuideLocales({ slug: 'legacy', title: 'Title', content: 'Body' }), ['de', 'en']);
  assert.deepEqual(indexableGuideLocales({ slug: 'empty', title: 'Empty' }), []);
  assert.deepEqual(indexableGuideLocales({ title: 'Orphan', content: 'Body' }), []);
  assert.deepEqual(indexableGuideLocales({ slug: 'empty', title_cs: 'Průvodce', content_cs: '<p>&nbsp;<br></p>' }), []);
});

test('seller worksheet and the buyer and seller entry points share one section in every language', () => {
  const guide = EDITORIAL_GUIDES.find(({ slug }) => slug === 'what-box-and-papers-mean-for-luxury-watches');
  for (const locale of locales) {
    const sheet = guide.translations[locale].sections.find(({ id }) => id === 'seller-inventory');
    assert.equal(sheet.linkPath, 'sell-trade');
    assert.ok(sheet.paragraphs.some((paragraph) => paragraph.includes('2022')));
    assert.ok(sheet.linkLabel);
    const dictionary = JSON.parse(read('src/locales/' + locale + '/common.json'));
    assert.ok(dictionary.pages.buyerProtection.checklists.inventoryLink);
    assert.ok(dictionary.pages.sellTrade.inventoryLink);
  }
  for (const path of ['app/[locale]/(public)/guides/page.jsx', 'src/page-content/SellTrade.jsx', 'src/components/buyer-protection/BpChecklists.jsx']) {
    assert.ok(read(path).includes(guide.slug + '#seller-inventory'), path);
  }
});

test('watch enquiry retains supplied information in the existing contact API payload in every language', () => {
  for (const locale of locales) {
    const copy = JSON.parse(read('src/locales/' + locale + '/common.json')).pages.sellTrade;
    const fields = new FormData();
    for (const [key, value] of Object.entries({ name: 'A Buyer', email: 'buyer@example.com', brand: '  Example Watch  ',
      model: '', year: '1990', reference: '123A', condition: 'Good', description: 'Two links, no card.', companyWebsite: '' })) fields.set(key, value);
    const body = buildSellTradeEnquiry(fields, copy, locale);
    const accepted = validateContactForm(body);
    assert.ok(accepted);
    assert.equal(accepted.subject, copy.formTitle);
    assert.equal(accepted.locale, locale);
    assert.equal(accepted.email, 'buyer@example.com');
    assert.equal(body.companyWebsite, '');
    assert.equal(accepted.message.split('\n').length, 5);
    assert.ok(accepted.message.includes(copy.placeholderBrand + ': Example Watch'));
    assert.ok(accepted.message.includes('Two links, no card.'));
    assert.ok(!accepted.message.includes(copy.placeholderModel + ':'));
  }
});
