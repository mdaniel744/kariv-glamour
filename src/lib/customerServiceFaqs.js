// Archived FAQ answers can still describe former sellers or immediate checkout.
// Match affirmative legacy claims in the displayed answer, preserving other CMS content.
const oldSellerClaims = [
  /\b(?:we|kariv(?: glamour)?) (?:also )?(?:sells?|offers?) (?:watches from )?(?:our|its) own (?:stock|inventory|watches)\b/i,
  /\b(?:private (?:owners|sellers), (?:independent )?businesses(?:,)? and kariv|private (?:owners|sellers) (?:can|may) (?:sell|list|offer) (?:their )?watches)\b/i,
  /\b(?:kariv(?: glamour)? verkauft|wir verkaufen) (?:auch )?(?:uhren aus (?:unserem|eigenem) bestand|eigenen bestand|eigene uhren)\b/i,
  /\bprivat(?:personen|verkäufer) können (?:bei uns |auf kariv )?(?:ihre )?uhren (?:verkaufen|anbieten)\b/i,
  /\buhren von privatpersonen, unternehmen und kariv selbst\b/i,
  /(?:kariv prodává|prodáváme) (?:také )?(?:vlastní (?:hodinky|zásoby)|hodinky z vlastních zásob)/i,
  /soukromí (?:prodejci|vlastníci) (?:mohou|můžou) (?:na kariv |u nás )?(?:prodávat|nabízet) (?:své )?hodinky/i,
  /hodinkami od soukromých vlastníků, podnikatelů i samotné společnosti kariv/i,
  /nach der bestellung ist die uhr 24 stunden reserviert/i,
  /für neue anfragen (?:ist die zahlung|sind zahlungen) derzeit deaktiviert/i,
  /im checkout senden sie kariv eine unverbindliche anfrage/i,
  /überweisen sie (?:den kaufpreis )?innerhalb der 24-stündigen reservierung/i,
];

export function customerServiceFaqs(marketplaceAnswers, localizedCmsAnswers) {
  const byQuestion = new Map();
  if (Array.isArray(marketplaceAnswers)) {
    for (const [index, faq] of marketplaceAnswers.entries()) {
      if (typeof faq?.q !== 'string' || typeof faq.a !== 'string') continue;
      byQuestion.set(faq.q.trim().toLowerCase(), { ...faq, id: `marketplace-${index}` });
    }
  }
  for (const faq of localizedCmsAnswers) {
    if (!faq.q?.trim() || !faq.a?.trim() || oldSellerClaims.some(claim => claim.test(faq.a))) continue;
    byQuestion.set(faq.q.trim().toLowerCase(), faq);
  }
  return [...byQuestion.values()];
}
