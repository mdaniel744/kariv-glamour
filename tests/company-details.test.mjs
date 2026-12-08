import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANY_DETAILS, getCompanyDetailsCopy, getSupportPhone } from '../src/lib/companyDetails.js';
import {
  getAllLegalPageFallbacks,
  getLegalPageFallback,
  mergeLegalPageFallbacks,
} from '../src/lib/legalPageFallbacks.js';

test('official company details remain complete and consistent', () => {
  assert.deepEqual(COMPANY_DETAILS, {
    legalName: 'Kariv Glamour s.r.o.',
    registeredAddress: 'Sokolovská 428/130, Karlín, CZ-18600 Praha, Czech Republic',
    companyId: '03964761',
    euid: 'CZVROR.03964761',
    vatId: 'CZ03964761',
    email: 'info@24kariv.com',
    manager: 'Peter Vasko',
  });
});

test('the configured support number renders a dialable international number or is omitted', () => {
  assert.deepEqual(getSupportPhone('+420 123 456 789'), { label: '+420 123 456 789', href: 'tel:+420123456789' });
  for (const value of ['', null, 'N/A', 'call us', '555', '+420123?x=1', '+0000000000']) {
    assert.equal(getSupportPhone(value), null);
  }
});

test('company-detail labels are localized for English and German legal pages', () => {
  assert.equal(getCompanyDetailsCopy('en').heading, 'Company details');
  assert.equal(getCompanyDetailsCopy('de').heading, 'Unternehmensangaben');
  assert.equal(getCompanyDetailsCopy('de').manager, 'Geschäftsführer');
  assert.equal(getCompanyDetailsCopy('cs').heading, 'Údaje o společnosti');
  assert.equal(getCompanyDetailsCopy('cs').manager, 'Jednatel');
  assert.equal(getCompanyDetailsCopy('fr'), getCompanyDetailsCopy('en'));
});

test('the Impressum remains available when remote legal content is unavailable', () => {
  const impressum = getLegalPageFallback('impressum');

  assert.equal(impressum.slug, 'impressum');
  assert.equal(impressum.title_de, 'Impressum');
  assert.match(impressum.content_de, /Verbraucherstreitbeilegung/);
});

test('every footer policy has complete English and German fallback content', () => {
  const expectedSlugs = [
    'shipping-policy',
    'returns-refund-policy',
    'warranty-policy',
    'terms-and-conditions',
    'privacy-policy',
    'cookie-policy',
    'authenticity-disclaimer',
    'brand-disclaimer',
    'impressum',
  ];

  assert.deepEqual(getAllLegalPageFallbacks().map((page) => page.slug), expectedSlugs);

  expectedSlugs.forEach((slug) => {
    const page = getLegalPageFallback(slug);
    assert.ok(page.title_en.length > 0, `${slug} needs an English title`);
    assert.ok(page.title_de.length > 0, `${slug} needs a German title`);
    assert.ok(page.content_en.length > 150, `${slug} needs English policy content`);
    assert.ok(page.content_de.length > 150, `${slug} needs German policy content`);
    assert.ok(page.title_cs.length > 0, `${slug} needs a Czech title`);
    assert.ok(page.content_cs.length > 150, `${slug} needs Czech policy content`);
  });
});

test('remote legal records override a matching fallback without hiding other policies', () => {
  const remotePrivacy = { slug: 'privacy-policy', title: 'Remote privacy text' };
  const merged = mergeLegalPageFallbacks([remotePrivacy]);

  const privacy = merged.find((page) => page.slug === 'privacy-policy');
  assert.equal(privacy.title, remotePrivacy.title);
  assert.equal(privacy.content_cs, getLegalPageFallback('privacy-policy').content_cs);
  assert.deepEqual(remotePrivacy, { slug: 'privacy-policy', title: 'Remote privacy text' }, 'input record is not mutated');
  assert.ok(merged.some((page) => page.slug === 'shipping-policy'));
  assert.equal(merged.length, getAllLegalPageFallbacks().length);
});

test('published human-authored Czech legal corrections take precedence', () => {
  const authored = { slug: 'privacy-policy', title_cs: 'Vlastní nadpis', content_cs: 'Právně schválený český text', seoTitle_cs: 'Vlastní SEO', seoDescription_cs: 'Vlastní popis' };
  const result = mergeLegalPageFallbacks([authored])[0];
  for (const [key, value] of Object.entries(authored)) assert.equal(result[key], value);
});

test('shipping policy states free EU delivery and delivery estimates in all languages', () => {
  const shipping = getLegalPageFallback('shipping-policy');

  assert.match(shipping.content_en, /within Germany:\*\* Shipping is free on every order\.[^\n]+1–3 working days\*\* after dispatch/);
  assert.match(shipping.content_en, /other EU countries:\*\* Shipping is free on every order\.[^\n]+2–7 working days\*\* after dispatch/);
  assert.match(shipping.content_de, /innerhalb Deutschlands:\*\* Der Versand ist bei jeder Bestellung kostenlos\. Nach dem Versand[^\n]+1–3 Werktage/);
  assert.match(shipping.content_de, /andere EU-Länder:\*\* Der Versand ist bei jeder Bestellung kostenlos\. Nach dem Versand[^\n]+2–7 Werktage/);
  assert.match(shipping.content_cs, /v Německu:\*\* Doprava je u každé objednávky zdarma\. Po odeslání[^\n]+1–3 pracovní dny/);
  assert.match(shipping.content_cs, /ostatních zemí EU:\*\* Doprava je u každé objednávky zdarma\. Po odeslání[^\n]+2–7 pracovních dnů/);
});
