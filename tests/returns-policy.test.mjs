import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getEscrowCopy } from '../src/lib/escrowCopy.js';
import { customerServiceFaqs } from '../src/lib/customerServiceFaqs.js';
import { mergeCatalogTranslations } from '../src/lib/catalogTranslations.js';
import { getAllLegalPageFallbacks, getLegalPageFallback, resolveLegalPage, withoutPolicyUpdateDates } from '../src/lib/legalPageFallbacks.js';

test('returns policy explains dealer returns, protected payout and legal rights in every language', () => {
  const policy = getLegalPageFallback('returns-refund-policy');
  assert.match(policy.content_en, /returned directly to the dealer/);
  assert.match(policy.content_en, /open an order case/);
  assert.match(policy.content_en, /secure guest order page or account/);
  assert.match(policy.content_en, /permit an earlier dealer payout/);
  assert.match(policy.content_en, /statutory withdrawal/);
  assert.match(policy.content_de, /direkt an diesen Händler/);
  assert.match(policy.content_de, /Bestellseite für Gäste oder im Kundenkonto/);
  assert.match(policy.content_de, /frühere Händlerauszahlung ermöglichen/);
  assert.match(policy.content_cs, /vracejí přímo tomuto dealerovi/);
  assert.match(policy.content_cs, /otevřete případ na stránce objednávky/);
  assert.match(policy.content_cs, /stránce objednávky pro hosty/);
  assert.match(policy.content_cs, /může Kariv prodejce vyplatit dříve/);
});

test('older dashboard text cannot replace the current returns instructions', () => {
  const staleRemote = {
    slug: 'returns-refund-policy',
    title: 'Returns',
    content: 'Dealer funds are released only when the buyer confirms authenticity.',
    content_en: '<p>For a Kariv-owned watch, Kariv arranges the refund.</p>',
    content_de: '<p>Für eine Uhr aus Karivs eigenem Bestand veranlasst Kariv die Erstattung.</p>',
    content_cs: '<p>Za hodinky z vlastních zásob zajišťuje refundaci Kariv.</p>',
  };
  const policy = resolveLegalPage(staleRemote);
  const fallback = getLegalPageFallback('returns-refund-policy');
  assert.equal(policy.title, staleRemote.title);
  for (const field of ['content', 'content_en', 'content_de', 'content_cs']) {
    assert.equal(policy[field], fallback[field]);
  }
  assert.equal(staleRemote.content, 'Dealer funds are released only when the buyer confirms authenticity.');
});

test('German deliveries disclose who pays postage for withdrawal and defects before a return', () => {
  const policy = getLegalPageFallback('returns-refund-policy');
  const germanDelivery = policy.content_de.split('**Lieferungen nach Deutschland.**')[1].split('**Andere Lieferziele.**')[0];
  assert.match(germanDelivery, /14 Tagen ab Erhalt/);
  assert.match(germanDelivery, /Sie tragen die unmittelbaren Kosten der Rücksendung an den verkaufenden Händler/);
  assert.match(germanDelivery, /Händler prüft die Reklamation.*trägt bei einer berechtigten Reklamation die angemessenen Kosten/);
  assert.match(germanDelivery, /Mängelrechte bestehen auch nach Ablauf der Widerrufsfrist/);
  assert.match(policy.content_de, /früheren Kauf gelten .* damals vereinbarten Bedingungen/);

  const { pages } = JSON.parse(readFileSync(new URL('../src/locales/de/common.json', import.meta.url), 'utf8'));
  const buyerProtection = JSON.stringify(pages.buyerProtection);
  assert.match(buyerProtection, /bei einem Widerruf wegen Nichtgefallens die Rücksendekosten/);
  assert.match(buyerProtection, /trägt der Händler die angemessenen Rücksendekosten/);
});

test('German storefront separates binding orders from historical requests while retaining statutory returns', () => {
  const { pages } = JSON.parse(readFileSync(new URL('../src/locales/de/common.json', import.meta.url), 'utf8'));
  const terms = getLegalPageFallback('terms-and-conditions').content_de;
  const shipping = getLegalPageFallback('shipping-policy').content_de;
  const returns = getLegalPageFallback('returns-refund-policy').content_de;
  const protection = pages.buyerProtection;
  for (const text of [terms, JSON.stringify(protection), pages.authentication.purchaseDesc, JSON.stringify(pages.customerService.marketplaceFaqs)]) {
    assert.match(text, /verbindlich/);
    assert.match(text, /Rechnung/);
    assert.doesNotMatch(text, /Anfragen (?:ist die Zahlung|sind Zahlungen) derzeit deaktiviert|ab Bestellung 24 Stunden|sofortigen Zahlungseingang/i);
  }
  for (const text of [terms, protection.faq.items.find(item => item.q.includes('Rechnung')).a]) {
    assert.match(text, /im Namen .*Händlers/);
    assert.match(text, /Zahlungsdaten .*Rechnung/);
    assert.match(text, /vor dem Versand/i);
  }
  assert.match(terms, /Zahlungspflichtig bestellen/);
  assert.match(terms, /Zahlungsfrist von .*24 Stunden.* beginnt mit der Rechnungsfreigabe/);
  assert.match(terms, /Kaufvertrag kommt .* mit diesem Händler zustande/);
  assert.match(terms, /Bereits gestellte unverbindliche Verfügbarkeitsanfragen bleiben unverbindlich/);
  assert.match(terms, /Der Händler bleibt Verkäufer/);
  assert.match(terms, /Kariv Glamour s\.r\.o\. nimmt .* als Vermittlerin/);
  assert.match(terms, /Für bestehende Bestellungen gelten .* Zahlungsbedingungen und Fristen/);
  for (const text of [terms, pages.authentication.purchaseDesc, protection.hero.description]) {
    assert.match(text, /bestätigter Zustellung .*?bis zu 14 Tage/i);
  }
  assert.match(shipping, /Zahlungseingang bestätigt .*1–3 Werktage für die Bearbeitung/);
  assert.match(shipping, /früheren unverbindlichen Anfragen beginnt allein durch die Anfrage keine Lieferfrist/);
  assert.doesNotMatch(shipping, /sofortigen Zahlungseingang/);
  assert.doesNotMatch(shipping, /Bei Bestellungen ab/);
  assert.match(shipping, /Für frühere Bestellungen/);
  assert.match(returns, /Bei einer früheren Bestellung mit direkter Zahlung/);
  assert.match(returns, /Online-Widerrufsfunktion.*an den Händler oder per E-Mail an Kariv/);
  assert.match(returns, /innerhalb von 14 Tagen nach Ihrem Widerruf/);
  assert.match(protection.moneyBack.returnSteps[1].text, /innerhalb von 14 Tagen nach Ihrem Widerruf/);
  assert.match(protection.escrow.importantText, /älteren Bestellungen/);
  assert.match(protection.moneyBack.withdrawalLink, /Vertrag widerrufen/);
});

test('retired CMS policies and FAQs do not restore automatic reservation or transfer instructions', () => {
  for (const [slug, content_de] of [
    ['shipping-policy', 'Die Lieferprognose im Checkout setzt einen sofortigen Zahlungseingang voraus.'],
    ['terms-and-conditions', 'Bei einer neuen Bestellung über Kariv wird die Uhr ab Bestellung <b>24 Stunden</b> für Sie reserviert.'],
    ['returns-refund-policy', 'Bei neuen Bestellungen über den Kariv-Checkout nimmt Kariv Glamour s.r.o. die Zahlung entgegen.'],
  ]) {
    const current = getLegalPageFallback(slug).content_de;
    assert.equal(resolveLegalPage({ slug, content_de }).content_de, current);
  }
  const defaults = [{ q: 'Wann zahlen?', a: 'Nach Erhalt der Rechnung.' }];
  assert.equal(customerServiceFaqs(defaults, [{ q: 'Wann zahlen?', a: 'Für neue Anfragen ist die Zahlung derzeit deaktiviert.' }])[0].a, defaults[0].a);
  for (const [slug, content_de] of [
    ['shipping-policy', 'Mit Ihrer unverbindlichen Anfrage beginnt noch keine Lieferfrist.'],
    ['terms-and-conditions', 'Im Checkout senden Sie Kariv eine <strong>unverbindliche Anfrage</strong>.'],
    ['terms-and-conditions', 'Für neue Anfragen ist die Zahlung derzeit deaktiviert.'],
  ]) {
    assert.equal(resolveLegalPage({ slug, content_de }).content_de, getLegalPageFallback(slug).content_de);
  }
  const cms = [{ q: 'Wann zahlen?', a: 'Nach der Bestellung ist die Uhr 24 Stunden reserviert.' }];
  assert.equal(customerServiceFaqs(defaults, cms)[0].a, defaults[0].a);
});

test('the previously bundled returns terms are replaced even after a dashboard metadata edit', () => {
  const policy = getLegalPageFallback('returns-refund-policy');
  for (const [locale, start, end, accountOnly] of [
    ['de', 'Lieferungen nach Deutschland.', 'Andere Lieferziele.', 'Eröffnen Sie auf der Bestellseite Ihres Kontos einen Fall und wählen Sie den Grund.'],
    ['en', 'Deliveries to Germany.', 'Other destinations.', 'Open an order case from your account and select the return/refund reason.'],
    ['cs', 'Doručení do Německa.', 'Ostatní místa doručení.', 'Otevřete případ na stránce objednávky ve svém účtu a zvolte důvod.'],
  ]) {
    const key = 'content_' + locale;
    const before = policy[key].split('**' + start + '**')[0];
    const after = policy[key].split('**' + end + '** ')[1];
    assert.ok(after);
    const archived = before + after + '\n\n' + accountOnly;
    const result = resolveLegalPage({ slug: policy.slug, [key]: archived, updated_date: '2026-12-07' });
    assert.equal(result[key], policy[key]);
  }
});

test('terms, authenticity and brand policies identify independent dealers in every language', () => {
  for (const slug of ['terms-and-conditions', 'authenticity-disclaimer', 'brand-disclaimer']) {
    const policy = getLegalPageFallback(slug);
    assert.match(policy.content_en, /independent professional dealer/i);
    assert.match(policy.content_de, /unabhängigen? gewerblichen? Händler/i);
    assert.match(policy.content_cs, /nezávislý podnikající prodejce/i);
    assert.doesNotMatch(policy.content_en, /own inventory|private owners/);
    assert.doesNotMatch(policy.content_de, /eigenem Bestand|privaten Eigentümern/);
    assert.doesNotMatch(policy.content_cs, /vlastních zásob|soukromých vlastníků/);
  }
});

test('each CMS language can independently supersede the marketplace policy revision', () => {
  const slug = 'returns-refund-policy';
  const row = { entity_id: 'policy-id', field_name: 'content', locale: 'en', value: '<p>We sell watches from <b>our own inventory</b> and facilitate listings from private owners and independent businesses.</p>', updated_at: '2026-12-03T00:00:00Z' };
  const translations = mergeCatalogTranslations('legal_page', [
    row,
    { ...row, locale: 'de', value: 'Aktuelle Rückgabebedingungen', updated_at: '2026-12-02T00:00:00Z' },
    { ...row, field_name: 'meta_description', locale: 'de', value: 'Neue Beschreibung', updated_at: '2026-12-02T00:00:00Z' },
  ]);
  const resolved = resolveLegalPage({ slug, ...translations[row.entity_id], updated_date: '2026-12-03T00:00:00Z' });
  const fallback = getLegalPageFallback(slug);
  assert.equal(resolved.content_de, 'Aktuelle Rückgabebedingungen');
  assert.equal(resolved.seoDescription_de, 'Neue Beschreibung');
  assert.equal(resolved.content_en, fallback.content_en);
  assert.equal(resolved.content_cs, fallback.content_cs);
});

test('a base-language policy can be revised without a translation row', () => {
  const page = resolveLegalPage({ slug: 'shipping-policy', language: 'de', content: 'Neue Versandbedingungen', updated_date: '2026-12-02T00:00:00Z' });
  assert.equal(page.content_de, 'Neue Versandbedingungen');
  assert.equal(page.content_en, getLegalPageFallback('shipping-policy').content_en);
  const legacy = resolveLegalPage({ slug: 'terms-and-conditions', content: 'Es gelten die Bedingungen Ihres Händlers.', content_de: 'Wir verkaufen Uhren aus eigenem Bestand.' });
  assert.equal(legacy.content_de, 'Es gelten die Bedingungen Ihres Händlers.');
});

test('both past shipping policies are retired independently of a metadata edit', () => {
  const fallback = getLegalPageFallback('shipping-policy');
  const decemberPolicy = fallback.content_en
    .replace('6 December 2026', '1 December 2026')
    .replace(/^Allow \*\*1–3 working days for handling\*\*[^\n]+\n\n/m, '')
    .replace('within Germany', 'within the Czech Republic')
    .replace('Delivery usually takes **1–3 working days** after dispatch.', 'Once your order has been confirmed and its status has been marked **Shipped**, delivery normally takes **1–3 business days**.')
    .replace('Delivery usually takes **2–7 working days** after dispatch.', 'Once your order has been confirmed and marked **Shipped**, delivery normally takes **3–7 business days**.');
  const octoberPolicy = decemberPolicy
    .replace('1 December 2026', '2 October 2026')
    .replace('## 1. Delivery destinations', '## 1. Where we deliver')
    .replace('The dealer named in the listing prepares and dispatches the watch. ', '');
  for (const content_en of [octoberPolicy, decemberPolicy]) {
    const current = resolveLegalPage({
      slug: fallback.slug,
      content_en,
      seoTitle_en: 'Delivery from your watch dealer',
      updated_date: '2026-12-05T00:00:00Z',
    });
    assert.equal(current.content_en, fallback.content_en);
    assert.equal(current.seoTitle_en, 'Delivery from your watch dealer');
  }
});

test('old custom marketplace-compatible terms and historical order instructions survive', () => {
  const page = {
    slug: 'terms-and-conditions',
    content_en: 'The named dealer sells the watch and arranges insured dispatch. For earlier purchases, our former policy said “We sell watches from our own inventory”. Your original seller remains responsible.',
    content_de: 'Bei früheren Käufen bleibt Ihr ursprünglicher Vertragspartner zuständig.',
    content_cs: 'Dřívější nákup se řídí smlouvou s původním prodávajícím.',
    seoDescription_de: 'Kaufbedingungen für unabhängige Händler in Deutschland.',
    updated_date: '2026-08-01T00:00:00Z',
  };
  const current = resolveLegalPage(page);
  for (const key of Object.keys(page)) assert.equal(current[key], page[key]);
});

test('protected-payment copy no longer requires explicit buyer authenticity confirmation', () => {
  for (const locale of ['en', 'de', 'cs']) {
    const copy = getEscrowCopy(locale);
    assert.match(copy.protectionDescription, /14/);
    assert.doesNotMatch(copy.protectionDescription, /confirm receipt and authenticity|Empfang und Echtheit|potvrzení převzetí a pravosti/i);
  }
});

test('buyer order form offers a return or refund case reason', () => {
  const source = readFileSync(new URL('../src/page-content/portal/PortalOrderDetail.jsx', import.meta.url), 'utf8');
  assert.match(source, /return_request: 'Request a return or refund'/);
  assert.match(source, /return_request: 'Rückgabe oder Erstattung beantragen'/);
  assert.match(source, /return_request: 'Žádost o vrácení nebo refundaci'/);
});

test('published policies omit revision datelines and keep dates in substantive terms', () => {
  for (const policy of getAllLegalPageFallbacks()) {
    for (const lang of ['de', 'en', 'cs']) {
      assert.doesNotMatch(policy['content_' + lang], /zuletzt aktualisiert:|last updated:|poslední aktualizace:/i);
    }
  }
  const terms = 'Der Widerruf ist bis 12. Januar 2027 möglich.';
  assert.equal(withoutPolicyUpdateDates('**Zuletzt aktualisiert:** 8. Dezember 2026\n\n' + terms), terms);
  assert.equal(withoutPolicyUpdateDates('<p><em>Last updated: December 8, 2026</em></p><p>' + terms + '</p>'), '<p>' + terms + '</p>');
  assert.equal(withoutPolicyUpdateDates('_Poslední aktualizace: 8. prosince 2026_\n\n' + terms), terms);
});
