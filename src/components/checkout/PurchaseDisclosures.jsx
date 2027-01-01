import React from 'react';
import { useTranslation } from 'react-i18next';
import LocalizedLink from '@/components/LocalizedLink';
import { GERMAN_VAT_RATE, getCheckoutQuote } from '@/lib/checkoutTerms';
import { formatPrice } from '@/lib/constants';
import { formatShippingEstimate } from '@/lib/shipping';

const copy = {
  fr: {
    title: 'Prix et protection de l’acheteur', price: 'Articles', shipping: 'Livraison assurée', protection: 'Protection de l’acheteur Kariv',
    tax: 'TVA', net: 'Prix hors taxes', total: 'Total TTC', method: 'Paiement', euroBank: 'Virement bancaire en euros', delivery: 'Livraison',
    deDelivery: 'En Allemagne uniquement. Préparation sous 1 à 3 jours ouvrables puis envoi assuré sous 1 à 3 jours ouvrables.',
    pending: 'Choisir le pays de livraison', unknownPrice: 'Prix indisponible', unavailable: 'Paiement en ligne indisponible',
    terms: 'Kariv conserve les fonds pendant la période de contrôle de 14 jours après réception.',
    release: 'Signalez tout problème dans ce délai pour suspendre le versement au vendeur.', more: 'Comment fonctionne la protection de l’acheteur ?',
  },
  es: {
    title: 'Precio y protección del comprador', price: 'Artículos', shipping: 'Envío asegurado', protection: 'Protección del comprador de Kariv',
    tax: 'IVA', net: 'Precio sin IVA', total: 'Total con IVA', method: 'Método de pago', euroBank: 'Transferencia bancaria en euros', delivery: 'Entrega',
    deDelivery: 'Solo en Alemania. Preparación en 1 a 3 días laborables y transporte asegurado en otros 1 a 3 días laborables.',
    pending: 'Selecciona el país de entrega', unknownPrice: 'Precio no disponible', unavailable: 'Pago en línea no disponible',
    terms: 'Kariv retiene el importe durante los 14 días de inspección tras la entrega.',
    release: 'Comunica cualquier incidencia dentro de ese plazo para suspender el pago al vendedor.', more: 'Cómo funciona la protección del comprador',
  },
  de: {
    title: 'Kaufpreis und Käuferschutz', price: 'Warenwert', shipping: 'Versicherter Versand',
    protection: 'Kariv Käuferschutz', tax: 'MwSt.', net: 'Warenwert netto', total: 'Gesamtpreis',
    method: 'Zahlungsart', euroBank: 'Banküberweisung in Euro', delivery: 'Lieferung',
    deDelivery: 'Nur nach Deutschland. Nach bestätigtem Zahlungseingang rechnen Sie mit 1–3 Werktagen für die Bearbeitung und weiteren 1–3 Werktagen für den versicherten Versand. Montag bis Samstag zählen als Werktage, bundesweite Feiertage ausgenommen.',
    estimate: 'Voraussichtliche Lieferung bei sofortigem Zahlungseingang',
    reservation: 'Die Uhr wird nach der Bestellung 24 Stunden reserviert. Überweisen Sie innerhalb dieser Frist. Ist der Betrag bereits unterwegs, reichen Sie den Beleg über Ihre Bestellung ein. Überweisen Sie nach Fristablauf nicht mehr.',
    pending: 'Lieferland auswählen', unknownPrice: 'Preis nicht verfügbar', unavailable: 'Onlinezahlung derzeit nicht verfügbar',
    terms: 'Sie kaufen beim genannten Händler. Sie überweisen an Kariv Glamour s.r.o. Die Bankverbindung steht nach der Bestellung in Ihren Bestelldetails. Kariv hält den Kaufpreis ohne Zusatzgebühr zurück. Ab bestätigter Zustellung können Sie die Uhr bis zu 14 Tage auf Echtheit und Übereinstimmung mit dem Angebot prüfen.',
    release: 'Bestätigen Sie in Ihrer Bestellung, dass die Uhr angekommen ist und der Beschreibung entspricht, kann Kariv den Händler früher auszahlen. Ohne offenen Fall kann die Auszahlung nach Ablauf der Frist erfolgen. Eine rechtzeitige Problemmeldung stoppt die Auszahlung bis zur Klärung.',
    more: 'So funktioniert der Käuferschutz',
  },
  en: {
    title: 'Price and buyer protection', price: 'Item subtotal', shipping: 'Insured shipping',
    protection: 'Kariv Buyer Protection', tax: 'VAT', net: 'Item price before VAT', total: 'Total',
    method: 'Payment method', euroBank: 'Bank transfer in euros', delivery: 'Delivery',
    deDelivery: '1–3 working days for handling and 1–3 working days for insured shipping within Germany.',
    pending: 'Select a delivery country', unknownPrice: 'Price unavailable', unavailable: 'Online payment is currently unavailable',
    terms: 'Buyer Protection is automatically included at no extra charge. Immediately after checkout, your secure order page shows the bank details for payment to Kariv Glamour s.r.o. Kariv holds the purchase price in escrow while you check the watch against the listing and inspect its authenticity for up to 14 days after confirmed delivery.',
    release: 'Confirm in your order that you received the watch and it matches its description to allow earlier release to the dealer. Otherwise, payment may be released after the period ends. Reporting a problem within the period holds payment until the case is resolved.',
    more: 'How Buyer Protection works',
  },
  cs: {
    title: 'Cena a ochrana kupujícího', price: 'Cena zboží', shipping: 'Pojištěná doprava',
    protection: 'Ochrana kupujícího Kariv', tax: 'DPH', net: 'Cena bez DPH', total: 'Celková cena',
    method: 'Způsob platby', euroBank: 'Bankovní převod v eurech', delivery: 'Doručení',
    deDelivery: 'Zpracování 1–3 pracovní dny a pojištěná doprava v Německu 1–3 pracovní dny.',
    pending: 'Vyberte zemi doručení', unknownPrice: 'Cena není k dispozici', unavailable: 'Platba online nyní není dostupná',
    terms: 'Ochrana kupujícího je automaticky zahrnuta bez příplatku. Ihned po objednání najdete na zabezpečené stránce objednávky bankovní údaje pro platbu společnosti Kariv Glamour s.r.o. Ta drží kupní cenu v úschově, abyste po potvrzeném doručení mohli až 14 dnů ověřovat pravost a shodu hodinek s popisem.',
    release: 'Pokud v objednávce potvrdíte převzetí a shodu hodinek s popisem, může Kariv vyplatit prodejce dříve. Po uplynutí lhůty je možné prostředky uvolnit, pokud nebyl otevřen případ. Včas nahlášený problém výplatu pozastaví až do vyřešení.',
    more: 'Jak funguje ochrana kupujícího',
  },
};

export function ProductBuyerProtection({ locale = 'de', paymentAvailable = false, invoiceOrder = false }) {
  const { t: translate } = useTranslation();
  const t = copy[locale] || copy.de;
  if (!paymentAvailable) return null;
  if (invoiceOrder) return (
    <div className="space-y-2 text-sm">
      <p>{translate('pages.checkout.invoice.method')}</p>
      <LocalizedLink to="/buyer-protection" className="text-xs underline underline-offset-2">{t.more}</LocalizedLink>
    </div>
  );
  return (
    <div className="space-y-2 text-sm">
      <p>{t.method} · {t.euroBank}</p>
      {locale === 'de' && <p className="text-xs leading-relaxed">Sie überweisen innerhalb von 24 Stunden an Kariv Glamour s.r.o. Käuferschutz ohne Aufpreis mit bis zu 14 Tagen Prüffrist ab bestätigter Zustellung.</p>}
      <details className="text-xs leading-relaxed">
        <summary className="cursor-pointer underline underline-offset-2">{t.more}</summary>
        <p className="mt-2">{t.terms}</p>
        <p className="mt-2">{t.release}</p>
        <LocalizedLink to="/buyer-protection" className="mt-2 inline-block underline underline-offset-2">{t.protection}</LocalizedLink>
      </details>
    </div>
  );
}

export default function PurchaseDisclosures({ amount, currency, country, orderedAt, locale = 'de', paymentAvailable = false, invoiceOrder = false, summaryOnly = false }) {
  const { t: translate } = useTranslation();
  const t = copy[locale] || copy.de;
  const quote = getCheckoutQuote({ amount, currency, country, orderedAt });
  const euros = value => formatPrice(value, 'EUR', locale);
  const { shipping } = quote;
  if (!paymentAvailable || quote.total == null) return <p role="status">{t.unavailable}</p>;
  if (invoiceOrder || summaryOnly) {
    return (
      <section className="space-y-3 text-sm">
        <dl className="space-y-2">
          <div className="flex justify-between gap-2"><dt>{t.net}</dt><dd>{euros(quote.netAmount)}</dd></div>
          <div className="flex justify-between gap-2"><dt>{t.tax} ({GERMAN_VAT_RATE} %)</dt><dd>{euros(quote.vatAmount)}</dd></div>
          <div className="flex justify-between gap-2"><dt>{t.shipping}</dt><dd>{euros(quote.shippingCost)}</dd></div>
          <div className="flex justify-between gap-2 border-t border-border pt-2 font-semibold">
            <dt>{t.total}</dt><dd>{euros(quote.total)}</dd>
          </div>
        </dl>
        {invoiceOrder && <div className="space-y-1.5 text-xs leading-relaxed">
          <p>{translate(summaryOnly ? 'pages.checkout.invoice.method' : 'pages.checkout.invoice.payment')}</p>
          <p>{translate('pages.checkout.invoice.delivery')}{' '}
            <LocalizedLink className="underline" to="/legal/shipping-policy">{translate('pages.checkout.shippingPolicyLink')}</LocalizedLink>
          </p>
          {!summaryOnly && <LocalizedLink className="inline-block underline" to="/buyer-protection">{t.more}</LocalizedLink>}
        </div>}
      </section>
    );
  }
  const rows = [
    [t.net, quote.netAmount == null ? t.unknownPrice : euros(quote.netAmount)],
    [t.tax + ' (' + GERMAN_VAT_RATE + ' %)', quote.vatAmount == null ? t.unknownPrice : euros(quote.vatAmount)],
    [t.shipping, shipping ? euros(quote.shippingCost) : t.pending],
    [t.protection, euros(quote.protectionFee)],
    [t.total, quote.total != null ? euros(quote.total) : shipping ? t.unknownPrice : t.pending],
  ];
  const deliveryDates = shipping?.earliestDeliveryDate ? formatShippingEstimate(shipping, locale) : '';
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 text-sm" aria-label={t.title}>
      <h3 className="font-semibold text-foreground">{t.title}</h3>
      <dl className="space-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className={label === t.total ? 'flex justify-between gap-2 border-t border-border pt-1 font-semibold' : 'flex justify-between gap-2'}>
            <dt>{label}</dt><dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      {shipping && <p><strong>{t.delivery}</strong> · {t.deDelivery}</p>}
      {deliveryDates && <p>{t.estimate || t.delivery} · {deliveryDates}</p>}
      <p><strong>{t.method}</strong> · {t.euroBank}</p>
      {t.reservation && <p>{t.reservation}</p>}
      <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
        <p>{t.terms}</p>
        <p>{t.release}</p>
        <LocalizedLink to="/buyer-protection" className="inline-block underline underline-offset-2">{t.more}</LocalizedLink>
      </div>
    </section>
  );
}
