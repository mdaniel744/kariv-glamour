import { ESCROW_STATUS_LABELS, ESCROW_STATUS_DESCRIPTIONS, ESCROW_STEPS } from './escrowConstants.js';

// Presentation only: canonical status values and payment transitions are unchanged.
const COPY = {
  en: {
    labels: ESCROW_STATUS_LABELS,
    descriptions: ESCROW_STATUS_DESCRIPTIONS,
    steps: Object.fromEntries(ESCROW_STEPS.map((step) => [step.key, step.label])),
    secured: 'Protected order payment',
    bank: 'Bank Transfer',
    bankDescription: 'Use the bank details and payment reference provided for this protected order.',
    active: 'Buyer Protection Active',
    protection: 'Kariv Glamour Buyer Protection',
    protectionDescription: 'For a protected order, your payment remains held during the 14-day period after courier-confirmed delivery. Request a return or report a problem during that period to keep the dealer payout on hold while the case is reviewed. If no case is open, payout may proceed after the period and required checks.',
  },
  cs: {
    labels: {
      pending_review: 'Čeká na potvrzení prodejcem',
      dealer_accepted: 'Prodejce potvrdil — čeká na platbu',
      funds_secured: 'Prostředky zajištěny',
      shipped: 'Hodinky odeslány',
      verified: 'Doručení potvrzeno',
      funds_released: 'Prostředky uvolněny prodejci',
      cancelled: 'Objednávka zrušena',
    },
    descriptions: {
      pending_review: 'Objednávka byla odeslána. Čeká se na potvrzení dostupnosti prodejcem.',
      dealer_accepted: 'Prodejce potvrdil dostupnost. Pokračujte prosím platbou pro zajištění objednávky.',
      funds_secured: 'Platba za chráněnou objednávku byla přijata. Prodejce může odeslat hodinky. Potvrzením doručení dopravcem začíná 14denní lhůta na kontrolu.',
      shipped: 'Vaše hodinky byly odeslány. Informace pro sledování najdete níže. Jakmile přepravce potvrdí doručení, automaticky začne 14denní lhůta pro kontrolu.',
      verified: 'Přepravce potvrdil doručení. Nyní běží vaše 14denní lhůta pro kontrolu. Žádost o vrácení či refundaci nebo jiný problém nahlaste u této objednávky. Pokud není otevřený případ, může po uplynutí lhůty a kontrolách následovat výplata prodejci.',
      funds_released: 'Transakce je dokončena. Skončila 14denní lhůta pro kontrolu a prostředky byly uvolněny prodejci.',
      cancelled: 'Tato objednávka byla zrušena.',
    },
    steps: { pending_review: 'Objednáno', dealer_accepted: 'Prodejce potvrdil', funds_secured: 'Platba zajištěna', shipped: 'Odesláno', verified: 'Doručeno', funds_released: 'Dokončeno' },
    secured: 'Platba za chráněnou objednávku',
    bank: 'Bankovní převod',
    bankDescription: 'Použijte bankovní údaje a platební referenci uvedené u této chráněné objednávky.',
    active: 'Ochrana kupujícího aktivní',
    protection: 'Ochrana kupujícího Kariv Glamour',
    protectionDescription: 'U chráněné objednávky zůstává platba zadržena po dobu 14 dnů od doručení potvrzeného dopravcem. Žádost o vrácení nebo nahlášení problému v této lhůtě pozastaví výplatu prodejci po dobu posouzení. Bez otevřeného případu může výplata po skončení lhůty a nutných kontrolách pokračovat.',
  },
  de: {
    labels: {
      pending_review: 'Prüfung durch Händler ausstehend',
      dealer_accepted: 'Vom Händler bestätigt — Zahlung ausstehend',
      funds_secured: 'Zahlung gesichert',
      shipped: 'Uhr versandt',
      verified: 'Zustellung bestätigt',
      funds_released: 'Guthaben an Händler freigegeben',
      cancelled: 'Bestellung storniert',
    },
    descriptions: {
      pending_review: 'Ihre Bestellung wurde aufgegeben. Die Verfügbarkeitsbestätigung des Händlers steht aus.',
      dealer_accepted: 'Der Händler hat die Verfügbarkeit bestätigt. Bitte bezahlen Sie jetzt, um die Bestellung zu sichern.',
      funds_secured: 'Die Zahlung für die geschützte Bestellung ist eingegangen. Der Händler kann die Uhr versenden. Mit der Zustellbestätigung des Versanddienstes beginnt die 14-tägige Prüffrist.',
      shipped: 'Ihre Uhr wurde versandt. Die Sendungsverfolgung finden Sie unten. Sobald der Kurier die Zustellung bestätigt, beginnt die 14-tägige Prüffrist automatisch.',
      verified: 'Der Versanddienst hat die Zustellung bestätigt. Ihre 14-tägige Prüffrist läuft jetzt. Melden Sie in dieser Zeit eine Rückgabe, Erstattung oder ein anderes Problem zur Bestellung. Ohne offenen Fall kann die Händlerauszahlung nach Ablauf der Frist und den erforderlichen Prüfungen erfolgen.',
      funds_released: 'Transaktion abgeschlossen. Die 14-tägige Prüffrist ist abgelaufen und das Guthaben wurde an den Händler freigegeben.',
      cancelled: 'Diese Bestellung wurde storniert.',
    },
    steps: { pending_review: 'Bestellt', dealer_accepted: 'Händler bestätigt', funds_secured: 'Zahlung gesichert', shipped: 'Versandt', verified: 'Zugestellt', funds_released: 'Abgeschlossen' },
    secured: 'Zahlung für eine geschützte Bestellung',
    bank: 'Banküberweisung',
    bankDescription: 'Verwenden Sie die Bankverbindung und den Verwendungszweck dieser geschützten Bestellung.',
    active: 'Käuferschutz aktiv',
    protection: 'Kariv Glamour Käuferschutz',
    protectionDescription: 'Bei einer geschützten Bestellung bleibt Ihre Zahlung 14 Tage nach der vom Versanddienst bestätigten Zustellung zurückgehalten. Eine Rückgabeanfrage oder Problemmeldung in dieser Zeit hält die Händlerauszahlung bis zur Klärung an. Ohne offenen Fall kann sie nach Ablauf der Frist und den erforderlichen Prüfungen erfolgen.',
  },
};

const inspection = {
  de: {
    awaitingLabel: 'Reserviert – Zahlung an Kariv ausstehend',
    awaiting: 'Ihre Uhr ist reserviert. Zahlen Sie per Überweisung an Kariv Glamour s.r.o. Die Bankverbindung und der Verwendungszweck stehen in Ihrer Bestellbestätigung.',
    reserved: 'Reserviert',
    protectionDescription: 'Kariv Glamour s.r.o. verwahrt Ihren Kaufpreis. Ab bestätigter Zustellung können Sie die Uhr bis zu 14 Tage prüfen. Ihre ausdrückliche Bestätigung von Empfang, Übereinstimmung und Echtheit erlaubt die frühere Auszahlung. Ein offener Fall hält die Auszahlung bis zur Klärung an.',
    verified: 'Die Zustellung ist bestätigt. Prüfen Sie die Uhr und melden Sie Probleme innerhalb von 14 Tagen über Ihre Bestellung. Sie können die frühere Auszahlung ausdrücklich freigeben. Ohne offenen Fall ist die Auszahlung nach Fristablauf und den erforderlichen Kontrollen möglich.',
    funds_released: 'Kariv hat den Kaufpreis für diese Bestellung an den Händler freigegeben.',
  },
  en: {
    awaitingLabel: 'Reserved – awaiting payment to Kariv',
    awaiting: 'Your watch is reserved. Transfer payment to Kariv Glamour s.r.o. using the bank details and payment reference on your order confirmation.',
    reserved: 'Reserved',
    protectionDescription: 'Kariv Glamour s.r.o. holds your payment. You have up to 14 days after confirmed delivery to inspect the watch. You can authorise earlier payout after checking receipt, conformity and authenticity. An open case holds payment until resolved.',
    verified: 'Delivery is confirmed. Inspect the watch and report any problem within 14 days through your order. You can expressly permit earlier payout. Otherwise, payout may proceed after the period and required checks if no case is open.',
    funds_released: 'Kariv has released the purchase price to the dealer for this order.',
  },
  cs: {
    awaitingLabel: 'Rezervováno – čeká na platbu společnosti Kariv',
    awaiting: 'Vaše hodinky jsou rezervované. Zaplaťte bankovním převodem společnosti Kariv Glamour s.r.o. podle bankovních údajů a platební reference v potvrzení objednávky.',
    reserved: 'Rezervováno',
    protectionDescription: 'Kariv Glamour s.r.o. drží vaši platbu v úschově. Od potvrzeného doručení máte až 14 dnů na kontrolu hodinek. Výslovným potvrzením převzetí, shody a pravosti umožníte dřívější výplatu. Otevřený případ ji pozastaví do vyřešení.',
    verified: 'Doručení je potvrzeno. Prohlédněte hodinky a případné problémy nahlaste přes objednávku do 14 dnů. Můžete výslovně povolit dřívější výplatu. Jinak lze prostředky uvolnit po uplynutí lhůty a provedení kontrol, pokud není otevřen případ.',
    funds_released: 'Kariv uvolnil kupní cenu této objednávky prodejci.',
  },
};

export function getEscrowCopy(locale = 'en', hasBuyerInspection = false) {
  const copy = COPY[locale] || COPY.en;
  if (!hasBuyerInspection) return copy;
  const { awaitingLabel, awaiting, reserved, protectionDescription, ...statuses } = inspection[locale] || inspection.en;
  return {
    ...copy, protectionDescription,
    labels: { ...copy.labels, dealer_accepted: awaitingLabel },
    steps: { ...copy.steps, dealer_accepted: reserved },
    descriptions: { ...copy.descriptions, dealer_accepted: awaiting, ...statuses },
  };
}
