import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customerServiceFaqs } from '../src/lib/customerServiceFaqs.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('authenticity guidance is complete and consistent in all three languages', () => {
  const required = [
    'heroDesc', 's1Title', 's1Desc', 'sellerChecksTitle', 's2Title', 's2Desc', 's3Title', 's3Desc',
    's4Title', 's4Desc', 's5Title', 's5Desc', 'noFakesTitle', 'noFakesDesc',
    'independenceTitle', 'independenceDesc', 'purchaseTitle', 'purchaseDesc',
    'operatorTitle', 'operatorIntro', 'companyDetailsLink', 'returnsLink', 'privacyLink',
  ];

  for (const locale of ['en', 'de', 'cs']) {
    const page = JSON.parse(read(`src/locales/${locale}/common.json`)).pages.authentication;
    for (const key of required) assert.ok(page[key]?.trim(), `${locale}: missing ${key}`);
    assert.match(page.heroDesc, /24kariv\.com/);
    assert.doesNotMatch(JSON.stringify(page), /fragrance|beauty industry|100% authenticity|every watch is physically authenticated/i);
  }
});

test('authenticity page points to company, return, privacy and contact information', () => {
  const source = read('src/page-content/Authentication.jsx');
  assert.match(source, /COMPANY_DETAILS\.legalName/);
  assert.match(source, /COMPANY_DETAILS\.registeredAddress/);
  assert.match(source, /COMPANY_DETAILS\.email/);
  for (const path of ['/legal/impressum', '/legal/returns-refund-policy', '/legal/privacy-policy', '/customer-service']) {
    assert.ok(source.includes(`to="${path}"`), `missing ${path}`);
  }
});

test('seller checks are explained without treating ownership as watch authentication', () => {
  const en = JSON.parse(read('src/locales/en/common.json')).pages.authentication;
  assert.match(en.s2Desc, /reviews business dealers/i);
  assert.match(en.s2Desc, /approval applies to the business/i);
  assert.match(en.heroDesc, /named dealer is responsible for the watch/i);
  assert.match(en.s3Desc, /proof of ownership/i);
  assert.match(en.s3Desc, /alone cannot establish authenticity/i);
  const disclaimer = read('src/page-content/LegalPage.jsx');
  assert.match(disclaimer, /slug === 'authenticity-disclaimer'/);
  assert.match(disclaimer, /pages\.authentication\.sellerChecksTitle/);
  assert.match(disclaimer, /pages\.authentication\.s2Desc/);
  assert.match(disclaimer, /pages\.authentication\.s3Desc/);
});

test('buyers get dealer-specific help and protected-order instructions in every language', () => {
  for (const [locale, dealer] of [['en', /dealer/i], ['de', /Händler/i], ['cs', /prodejc/i]]) {
    const { pages } = JSON.parse(read(`src/locales/${locale}/common.json`));
    assert.match(pages.buyerProtection.hero.description, dealer);
    assert.match(pages.authentication.heroDesc, dealer);
    assert.match(pages.buyerProtection.escrow.intro, /14/);
    assert.match(pages.buyerProtection.escrow.highlight, dealer);
    const [seller, returns] = customerServiceFaqs(pages.customerService.marketplaceFaqs, []);
    assert.match(seller.a, dealer);
    assert.match(returns.a, dealer);
    assert.doesNotMatch(JSON.stringify([pages.authentication, pages.buyerProtection]), /private owners|soukromí vlastníci|Kariv verkauft auch eigenen Bestand/i);
  }
});

test('archived retail FAQs cannot contradict dealer guidance and updated answers remain visible', () => {
  const defaults = [{ q: 'Who sells the watch?', a: 'The dealer named in the listing.' }];
  const cms = [
    { id: 'duplicate', q: ' Who sells the watch? ', a: 'A dealer.' },
    { id: 'old-en', q: 'Is this store stock?', a: 'We also sell our own watches.' },
    { id: 'old-de', q: 'Welche Uhren?', a: 'Kariv verkauft auch eigenen Bestand.' },
    { id: 'old-cs', q: 'Čí hodinky?', a: 'Kariv prodává také vlastní hodinky.' },
    { id: 'updated', q: 'Can I compare watches?', a: 'Yes, save a watch to your wishlist.' },
  ];
  assert.deepEqual(customerServiceFaqs(defaults, cms).map(faq => faq.id), ['duplicate', 'updated']);
  assert.deepEqual(customerServiceFaqs(defaults, []).map(faq => faq.id), ['marketplace-0']);
  cms[1].a = 'The dealer on the listing can confirm availability.';
  assert.ok(customerServiceFaqs(defaults, cms).some(faq => faq.id === 'old-en'));
});

test('footer links to authenticity guidance and the supplied social profiles', () => {
  const footer = read('src/components/layout/Footer.jsx');
  assert.match(footer, /to="\/authentication"/);
  assert.match(footer, /to="\/legal\/brand-disclaimer"/);
  assert.match(footer, /footer\.authenticityStatement/);
  assert.match(footer, /https:\/\/www\.instagram\.com\/karivglamour\//);
  assert.match(footer, /https:\/\/www\.facebook\.com\/people\/Kariv-Glamour\/100063754812707\//);
  assert.ok(footer.indexOf("{ title: t('footer.legal')") < footer.indexOf("<nav aria-label={t('footer.followUs')}"));
  assert.match(footer, /className="max-w-5xl text-xs leading-relaxed/);
  for (const locale of ['en', 'de', 'cs']) {
    const navigation = JSON.parse(read(`src/locales/${locale}/navigation.json`));
    assert.ok(navigation.footer.independenceDisclaimer);
    assert.ok(navigation.footer.authenticityStatement);
    assert.ok(navigation.footer.authenticityStandards);
    assert.ok(navigation.footer.followUs);
    assert.doesNotMatch(navigation.footer.authenticityStatement, /100%/);
  }
});
