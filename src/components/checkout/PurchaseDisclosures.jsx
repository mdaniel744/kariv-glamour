import React from 'react';
import LocalizedLink from '@/components/LocalizedLink';
import { getCheckoutQuote } from '@/lib/checkoutTerms';
import { formatPrice } from '@/lib/constants';
import { formatShippingEstimate } from '@/lib/shipping';

const copy = {
  de: {
    title: 'Kaufpreis und Käuferschutz', price: 'Warenwert', shipping: 'Versicherter Versand',
    protection: 'Kariv Käuferschutz', tax: 'Zusätzliche MwSt. an der Kasse', total: 'Gesamtpreis',
    taxNote: 'Der angezeigte Endpreis enthält die anfallende MwSt. Ein gesonderter Steuerausweis richtet sich nach der Rechnung des Händlers.',
    method: 'Zahlungsart', euroBank: 'Banküberweisung in Euro', delivery: 'Lieferung',
    dealerPrice: 'Für den Kauf über Kariv muss der Händler einen Preis in Euro im Angebot hinterlegen. Kontaktieren Sie dazu den im Angebot genannten Händler.',
    deDelivery: '1–3 Werktage Bearbeitung und 1–3 Werktage versicherter Versand innerhalb Deutschlands.',
    euDelivery: '2–7 Werktage nach Versand in das gewählte EU-Land.',
    pending: 'Lieferland auswählen', unknownPrice: 'Preis nicht verfügbar', unavailable: 'Onlinezahlung derzeit nicht verfügbar',
    terms: 'Bei einer Bestellung über Kariv ist der Käuferschutz ohne Aufpreis enthalten. Direkt nach der Bestellung erhalten Sie im geschützten Bestellzugang die Bankverbindung für Ihre Zahlung an Kariv Glamour s.r.o. Kariv hält den Kaufpreis treuhänderisch, während Sie die Uhr nach bestätigter Zustellung bis zu 14 Tage lang auf Übereinstimmung mit der Beschreibung und auf Echtheit prüfen.',
    release: 'Bestätigen Sie in Ihrer Bestellung, dass die Uhr angekommen ist und der Beschreibung entspricht, kann Kariv den Händler früher auszahlen. Ohne offenen Fall kann die Auszahlung nach Ablauf der Frist erfolgen. Eine rechtzeitige Problemmeldung stoppt die Auszahlung bis zur Klärung.',
    more: 'So funktioniert der Käuferschutz',
  },
  en: {
    title: 'Price and buyer protection', price: 'Item subtotal', shipping: 'Insured shipping',
    protection: 'Kariv Buyer Protection', tax: 'Additional VAT at checkout', total: 'Total',
    taxNote: 'The displayed price includes applicable VAT. Any separate VAT breakdown depends on the dealer’s invoice.',
    method: 'Payment method', euroBank: 'Bank transfer in euros', delivery: 'Delivery',
    dealerPrice: 'Ask the dealer named in the listing to publish a price in euros before ordering this watch through Kariv.',
    deDelivery: '1–3 working days for handling and 1–3 working days for insured shipping within Germany.',
    euDelivery: '2–7 working days after dispatch to the selected EU country.',
    pending: 'Select a delivery country', unknownPrice: 'Price unavailable', unavailable: 'Online payment is currently unavailable',
    terms: 'Buyer Protection is automatically included at no extra charge. Immediately after checkout, your secure order page shows the bank details for payment to Kariv Glamour s.r.o. Kariv holds the purchase price in escrow while you check the watch against the listing and inspect its authenticity for up to 14 days after confirmed delivery.',
    release: 'Confirm in your order that you received the watch and it matches its description to allow earlier release to the dealer. Otherwise, payment may be released after the period ends. Reporting a problem within the period holds payment until the case is resolved.',
    more: 'How Buyer Protection works',
  },
  cs: {
    title: 'Cena a ochrana kupujícího', price: 'Cena zboží', shipping: 'Pojištěná doprava',
    protection: 'Ochrana kupujícího Kariv', tax: 'Dodatečná DPH při platbě', total: 'Celková cena',
    taxNote: 'Uvedená konečná cena zahrnuje případnou DPH. Samostatné vyčíslení DPH závisí na faktuře prodejce.',
    method: 'Způsob platby', euroBank: 'Bankovní převod v eurech', delivery: 'Doručení',
    dealerPrice: 'Pro objednání přes Kariv musí prodejce v nabídce uvést cenu v eurech. Obraťte se na prodejce uvedeného u těchto hodinek.',
    deDelivery: 'Zpracování 1–3 pracovní dny a pojištěná doprava v Německu 1–3 pracovní dny.',
    euDelivery: '2–7 pracovních dnů po odeslání do zvolené země EU.',
    pending: 'Vyberte zemi doručení', unknownPrice: 'Cena není k dispozici', unavailable: 'Platba online nyní není dostupná',
    terms: 'Ochrana kupujícího je automaticky zahrnuta bez příplatku. Ihned po objednání najdete na zabezpečené stránce objednávky bankovní údaje pro platbu společnosti Kariv Glamour s.r.o. Ta drží kupní cenu v úschově, abyste po potvrzeném doručení mohli až 14 dnů ověřovat pravost a shodu hodinek s popisem.',
    release: 'Pokud v objednávce potvrdíte převzetí a shodu hodinek s popisem, může Kariv vyplatit prodejce dříve. Po uplynutí lhůty je možné prostředky uvolnit, pokud nebyl otevřen případ. Včas nahlášený problém výplatu pozastaví až do vyřešení.',
    more: 'Jak funguje ochrana kupujícího',
  },
};

export default function PurchaseDisclosures({ amount, currency, country, orderedAt, locale = 'de', paymentAvailable = false, compact = false }) {
  const t = copy[locale] || copy.de;
  const quote = getCheckoutQuote({ amount, currency, country, orderedAt });
  const euros = value => formatPrice(value, 'EUR', locale);
  const { shipping } = quote;
  if (quote.currency && quote.currency !== 'EUR') {
    return (
      <section className="space-y-2 border-t border-border pt-4 text-sm" aria-label={t.price}>
        <p><strong>{t.price}</strong> · {new Intl.NumberFormat(locale, {
          style: 'currency', currency: quote.currency, currencyDisplay: 'code',
        }).format(quote.subtotal)}</p>
        <p>{t.dealerPrice}</p>
      </section>
    );
  }
  const rows = [
    [t.price, quote.subtotal == null ? t.unknownPrice : formatPrice(quote.subtotal, quote.currency, locale)],
    [t.shipping, shipping ? euros(quote.shippingCost) : t.pending],
    [t.protection, euros(quote.protectionFee)],
    [t.tax, euros(quote.additionalTax)],
    [t.total, quote.total != null ? euros(quote.total) : shipping ? t.unknownPrice : t.pending],
  ];
  const deliveryDates = shipping?.earliestDeliveryDate ? formatShippingEstimate(shipping, locale) : '';
  return (
    <section className={compact ? 'space-y-3 border-t border-border pt-4 text-sm' : 'space-y-4 rounded-lg border border-border bg-card p-4 text-sm'} aria-label={t.title}>
      <h3 className="font-semibold text-foreground">{t.title}</h3>
      <dl className="space-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className={label === t.total ? 'flex justify-between gap-2 border-t border-border pt-1 font-semibold' : 'flex justify-between gap-2'}>
            <dt>{label}</dt><dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">{t.taxNote}</p>
      {shipping && <p><strong>{t.delivery}</strong> · {shipping.countryCode === 'DE' ? t.deDelivery : t.euDelivery} {deliveryDates}</p>}
      <p><strong>{t.method}</strong> · {paymentAvailable && quote.total != null ? t.euroBank : shipping ? t.unavailable : t.pending}</p>
      <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
        <p>{t.terms}</p>
        <p>{t.release}</p>
        <LocalizedLink to="/buyer-protection" className="inline-block underline underline-offset-2">{t.more}</LocalizedLink>
      </div>
    </section>
  );
}
