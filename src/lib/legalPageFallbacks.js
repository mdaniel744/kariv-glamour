import { CZECH_LEGAL_PAGES } from './legalPageCzech.js';
import { FRENCH_LEGAL_PAGES } from './legalPageFrench.js';
import { SPANISH_LEGAL_PAGES } from './legalPageSpanish.js';
import { supersededLegalField } from './legacyLegalCopy.js';
import { normalizeLocale, SUPPORTED_LOCALES } from './locales.js';
import { COMPANY_DETAILS } from './companyDetails.js';


function createLegalPage({ slug, titleEn, titleDe, descriptionEn, descriptionDe, contentEn, contentDe }) {
  const cs = CZECH_LEGAL_PAGES[slug];
  const fr = FRENCH_LEGAL_PAGES[slug];
  const es = SPANISH_LEGAL_PAGES[slug];
  return Object.freeze({
    slug,
    title: titleEn,
    title_en: titleEn,
    title_de: titleDe,
    title_cs: cs.title,
    title_fr: fr.title,
    title_es: es.title,
    content: contentEn,
    content_en: contentEn,
    content_de: contentDe,
    content_cs: cs.content,
    content_fr: fr.content,
    content_es: es.content,
    seoTitle: `${titleEn} | Kariv Glamour`,
    seoTitle_en: `${titleEn} | Kariv Glamour`,
    seoTitle_de: `${titleDe} | Kariv Glamour`,
    seoTitle_cs: `${cs.title} | Kariv Glamour`,
    seoTitle_fr: `${fr.title} | Kariv Glamour`,
    seoTitle_es: `${es.title} | Kariv Glamour`,
    seoDescription: descriptionEn,
    seoDescription_en: descriptionEn,
    seoDescription_de: descriptionDe,
    seoDescription_cs: cs.description,
    seoDescription_fr: fr.description,
    seoDescription_es: es.description,
  });
}

const SHIPPING_POLICY = createLegalPage({
  slug: 'shipping-policy',
  titleEn: 'Shipping Information',
  titleDe: 'Versandinformationen',
  descriptionEn: 'How marketplace dealers ship watches, with delivery estimates, tracking, insurance and customs information.',
  descriptionDe: 'Wie Händler auf dem Marktplatz Uhren versenden, mit Lieferzeiten, Sendungsverfolgung, Versicherung und Zollhinweisen.',
  contentEn: `## 1. Delivery destinations

The dealer named in the listing prepares and dispatches the watch. For new orders through Kariv, delivery is currently available only to addresses in Germany. Earlier orders keep the delivery terms agreed at purchase. Insured shipping is free. If an order cannot be delivered to the address supplied, we will contact you before shipment and arrange an appropriate solution or refund.

## 2. Shipping charges and delivery estimates

- **Delivery within Germany:** Shipping is free on every order. Delivery usually takes **1–3 working days** after dispatch.

Allow **1–3 working days for handling** after Kariv confirms receipt of the bank transfer. Invoice preparation and the transfer take additional time. An earlier non-binding enquiry alone does not start the delivery period.

Handling and transit days are Monday to Saturday, excluding German national holidays. For payments confirmed at or after **14:00 Berlin time**, on a Sunday or on a national holiday, the period starts the next working day. The delivery estimate at checkout assumes prompt receipt of payment.

These timeframes are estimates rather than guaranteed delivery dates. Seller handling and any separately agreed inspection take place before dispatch; a physical authenticity check is not automatically included with every order. Carrier disruptions, public holidays or events outside reasonable control may delay delivery. Any applicable tax or other mandatory amount payable through Kariv Glamour is shown before the order is placed.

## 3. Insured and tracked delivery

For new Kariv orders, the dealer must send the watch by a trackable and appropriately insured service. Signature or identity confirmation may be required at delivery. Tracking information is added to the order when available. Do not authorise an unattended delivery for a high-value shipment unless you accept the associated risk and the carrier allows it.

Unless you independently appoint a carrier that was not offered through the transaction, responsibility for the watch remains with the professional seller until you, or a person designated by you, receives it.

## 4. Address changes and failed delivery

Check the delivery address carefully before placing an order. For security reasons, an address normally cannot be changed after dispatch. Additional carrier charges caused by an incorrect address, repeated delivery attempts or an uncollected parcel may be charged where permitted by law and disclosed to you.

## 5. Customs and import charges

Goods dispatched and delivered within the EU customs territory do not attract customs duty simply because they cross a border between EU countries. If a watch is dispatched from outside that territory, import procedures, taxes or clearance charges may apply. The seller must make the dispatch location and responsibility for any such charges clear before purchase. Free delivery within Germany refers to the shipping charge and does not, by itself, mean that an imported watch is free of tax or duty. Contact Kariv before ordering if the dispatch location or total cost is unclear.

## 6. On delivery

Inspect the outer package before accepting it. If it is visibly damaged, note the damage with the carrier where possible, photograph the package before opening it, keep all packaging and contact [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) promptly. For loss, theft, damage or a delivery discrepancy, include your order number, photographs and any carrier report. This reporting request does not limit mandatory consumer rights.`,
  contentDe: `## 1. Liefergebiete

Der im Angebot genannte Händler bereitet die Uhr für den Versand vor und versendet sie. Für neue Bestellungen über Kariv ist die Lieferung derzeit ausschließlich an Adressen in Deutschland möglich. Der versicherte Versand ist kostenlos. Für frühere Bestellungen gelten die bei Vertragsschluss vereinbarten Lieferbedingungen. Kann eine Bestellung nicht an die angegebene Adresse geliefert werden, kontaktieren wir Sie vor dem Versand und vereinbaren eine geeignete Lösung oder Erstattung.

## 2. Versandkosten und Lieferprognosen

- **Lieferung innerhalb Deutschlands:** Der Versand ist bei jeder Bestellung kostenlos. Nach dem Versand dauert die Lieferung in der Regel **1–3 Werktage**.

Bei einer Bestellung mit Zahlung per Überweisung beginnt die Bearbeitungszeit mit dem bestätigten Zahlungseingang. Die Zeiten für die Ausstellung der Rechnung und die Überweisung kommen hinzu. Bei früheren unverbindlichen Anfragen beginnt allein durch die Anfrage keine Lieferfrist.

Sobald Kariv den Zahlungseingang bestätigt hat, benötigt der Händler in der Regel **1–3 Werktage für die Bearbeitung**. Für Bearbeitung und Transport zählen Montag bis Samstag. Bundesweite Feiertage sind ausgenommen. Bei einer Zahlungsbestätigung ab **14 Uhr (Berliner Zeit)**, an einem Sonntag oder bundesweiten Feiertag beginnt die Frist am nächsten Werktag. Die voraussichtliche Lieferung im Checkout setzt einen zeitnahen Zahlungseingang voraus.

Diese Zeiträume sind Schätzungen und keine garantierten Liefertermine. Bearbeitung durch den Verkäufer und gesondert vereinbarte Prüfungen erfolgen vor dem Versand; eine physische Echtheitsprüfung ist nicht automatisch bei jeder Bestellung enthalten. Störungen beim Versanddienstleister, Feiertage oder Ereignisse außerhalb des zumutbaren Einflussbereichs können die Lieferung verzögern. Alle anfallenden Steuern oder sonstigen verpflichtenden Beträge, die über Kariv Glamour zu zahlen sind, werden vor einem verbindlichen Kauf angezeigt.

## 3. Versicherter Versand mit Sendungsverfolgung

Bei neuen Bestellungen über Kariv muss der Händler die Uhr mit einer nachverfolgbaren und angemessen versicherten Versandart versenden. Bei der Zustellung kann eine Unterschrift oder Identitätsprüfung erforderlich sein. Die Sendungsverfolgung wird der Bestellung hinzugefügt, sobald sie verfügbar ist. Erteilen Sie für hochwertige Sendungen keine Abstellgenehmigung, sofern Sie das damit verbundene Risiko nicht übernehmen und der Versanddienstleister dies nicht zulässt.

Sofern Sie nicht selbst einen von der Transaktion unabhängigen Versanddienstleister beauftragen, verbleibt die Verantwortung für die Uhr beim gewerblichen Verkäufer, bis Sie oder eine von Ihnen benannte Person sie erhalten haben.

## 4. Adressänderungen und fehlgeschlagene Zustellung

Prüfen Sie die Lieferadresse vor der Bestellung sorgfältig. Aus Sicherheitsgründen kann sie nach dem Versand normalerweise nicht mehr geändert werden. Zusätzliche Kosten aufgrund einer falschen Adresse, wiederholter Zustellversuche oder einer nicht abgeholten Sendung können, soweit gesetzlich zulässig und Ihnen mitgeteilt, berechnet werden.

## 5. Zoll und Einfuhrabgaben

Waren, die innerhalb des EU-Zollgebiets versendet und zugestellt werden, unterliegen nicht allein wegen einer Grenze zwischen EU-Ländern einem Zoll. Wird eine Uhr von außerhalb dieses Gebiets versendet, können Einfuhrverfahren, Steuern oder Abfertigungsgebühren anfallen. Verkäufer müssen Versandort und Verantwortlichkeit für solche Kosten vor dem Kauf klar angeben. Kostenloser Versand nach Deutschland bezieht sich auf die Transportkosten und bedeutet für sich genommen keine Steuer- oder Zollfreiheit einer eingeführten Uhr. Kontaktieren Sie Kariv vor der Bestellung, wenn Versandort oder Gesamtkosten unklar sind.

## 6. Bei der Zustellung

Prüfen Sie die Außenverpackung vor der Annahme. Dokumentieren Sie sichtbare Schäden nach Möglichkeit beim Versanddienstleister, fotografieren Sie das Paket vor dem Öffnen, bewahren Sie die gesamte Verpackung auf und kontaktieren Sie zeitnah [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}). Geben Sie bei Verlust, Diebstahl, Beschädigung oder Lieferabweichungen Ihre Bestellnummer, Fotos und einen vorhandenen Zustellbericht an. Diese Meldebitte schränkt zwingende Verbraucherrechte nicht ein.`,
});

const RETURNS_POLICY = createLegalPage({
  slug: 'returns-refund-policy',
  titleEn: 'Returns & Refunds',
  titleDe: 'Rückgabe & Rückerstattung',
  descriptionEn: 'How to withdraw from a marketplace purchase, return a watch to your dealer and request a refund.',
  descriptionDe: 'Wie Sie einen Marktplatzkauf widerrufen, die Uhr an Ihren Händler zurücksenden und eine Erstattung erhalten.',
  contentEn: `Watches listed on 24kariv.com are sold by the independent professional dealer named in the listing. That dealer handles returns and owes any refund due. Earlier non-binding availability enquiries create no obligation to buy or pay, even after binding ordering was introduced. For orders with Kariv Buyer Protection, Kariv Glamour s.r.o. holds the purchase price until release to the dealer. For an earlier purchase, use the seller and terms on your order confirmation.

## 1. Statutory right of withdrawal

If you are an EU/EEA consumer buying online from a professional seller, you generally have 14 days after you, or a person designated by you, receives the watch to withdraw from the purchase without giving a reason. Mandatory rights in your country may provide additional protection.

Before the deadline, use the [online withdrawal form](/legal/widerruf) or send a clear statement to the dealer or email Kariv at [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}). If possible, include your name, order number, the watch and a reliable contact method; a reason is not required. We will acknowledge your notice, forward it to your dealer and coordinate return instructions. You do not need the dealer's prior approval to exercise a statutory withdrawal right.

## 2. Returning the watch

After giving notice, send the watch back within 14 days. Watches are returned directly to the dealer who sold them. Use the return address on your order or contact Kariv promptly to confirm it, including for cross-border returns. Kariv's registered office is not a return address.

Use a trackable, appropriately insured service, package the watch securely and retain proof of shipment. Return the box, papers, certificates, warranty card, spare links and other items supplied with the watch where available. Missing outer packaging alone does not cancel a statutory withdrawal right, although missing items or avoidable damage may affect the amount refundable where the law permits.

You may inspect a watch as you would reasonably be permitted to do in a shop. You may be responsible for diminished value caused by handling beyond what is necessary to establish its nature, characteristics and functioning. This does not remove statutory rights relating to defects or a product that is not as described.

**Deliveries to Germany.** If you change your mind, notify the dealer or Kariv of your withdrawal within 14 days of receipt. You pay the direct cost of sending the watch back to the dealer. If the watch is defective or differs from its description, contact the dealer or [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) with your order number before shipping it. The dealer will review the issue, provide return instructions and cover reasonable insured return postage for a justified claim. Your rights if the watch is defective continue beyond the withdrawal period.

**Other destinations.** For a change-of-mind withdrawal, the consumer may bear the direct return-shipping cost only if this was disclosed before purchase and the seller has not agreed to cover it. For an accepted defect, misdescription or seller error, the responsible professional seller bears reasonable return costs. Ask Kariv for the correct dealer address and suitable insurance instructions before sending a high-value watch across a border.

### Escrow-protected orders

For an order with Kariv Buyer Protection, the 14-day inspection period starts at confirmed delivery. You can confirm receipt, conformity and authenticity to permit an earlier dealer payout, or open an order case from your secure guest order page or account if there is a problem. A timely case holds payout until it is resolved. If you cannot access your order, contact Kariv promptly with the order reference. Email notice to Kariv or the dealer is sufficient to exercise a statutory withdrawal right. If the period expires without an open case, Kariv may pay the dealer after the required checks. Earlier orders retain the payment terms on their confirmation. Your statutory rights continue.

## 3. Refund timing and method

For a valid withdrawal, the amount legally due—including the cost of the least expensive standard delivery offered for the original order—must be refunded without undue delay and no later than 14 days after the withdrawal notice. The seller may withhold reimbursement until the watch is received or you provide evidence of return, whichever occurs first. A full refund is due where no lawful deduction applies; handling beyond what is needed to inspect the watch may result in a lawful deduction for diminished value.

For an earlier order paid directly to the dealer, that dealer is responsible for the refund and Kariv coordinates and follows up on the case. While Kariv holds the funds, Kariv coordinates any eligible refund from those funds. A prior payout does not affect your legal rights against the dealer. Refunds use the original payment method unless another method is expressly agreed, without additional refund fees. Extra costs for an upgraded delivery method are not refundable unless required by law. A bank or payment provider may take additional time to show an issued refund in your account.

## 4. Defective, damaged or misdescribed watches

If a watch arrives damaged, defective, incomplete, inauthentic or materially different from the listing, contact us promptly with your order number, photographs and a clear description. For an escrow-protected order, also open an order dispute during its inspection period to keep protected funds on hold. That period does not shorten mandatory rights against the seller. Avoid further use or alteration while the issue is assessed. Kariv will coordinate the dealer's return address and, where appropriate, inspection, repair, replacement, price reduction or refund with the responsible seller. Reasonable return costs for a valid defect or seller error will not be charged to the consumer.

## 5. Exceptions

The right of withdrawal may be excluded only where the law permits—for example, for a genuinely personalised item made to your specification. A listing marked “final sale” does not override mandatory consumer rights.

## 6. Questions

Contact [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) before returning any high-value item. Nothing in this policy limits rights that cannot lawfully be excluded.`,
  contentDe: `Uhren auf 24kariv.com werden vom unabhängigen gewerblichen Händler verkauft, der im Angebot genannt ist. Dieser Händler bearbeitet Rückgaben und schuldet fällige Erstattungen. Eine frühere unverbindliche Verfügbarkeitsanfrage bleibt auch nach Einführung der verbindlichen Bestellung ohne Kauf- oder Zahlungspflicht. Bei einer Bestellung mit Kariv Käuferschutz hält Kariv Glamour s.r.o. den gezahlten Kaufpreis bis zur Freigabe an den Händler zurück. Bei einem früheren Kauf gelten der in der Bestellbestätigung genannte Verkäufer und die damals vereinbarten Bedingungen.

## 1. Gesetzliches Widerrufsrecht

Wenn Sie als Verbraucher im EU-/EWR-Raum online bei einem gewerblichen Verkäufer kaufen, haben Sie grundsätzlich 14 Tage ab dem Tag, an dem Sie oder eine von Ihnen benannte Person die Uhr erhalten, um den Kauf ohne Angabe von Gründen zu widerrufen. Zwingende Vorschriften Ihres Landes können zusätzlichen Schutz bieten.

Nutzen Sie vor Fristablauf die [Online-Widerrufsfunktion](/legal/widerruf) oder senden Sie eine eindeutige Erklärung an den Händler oder per E-Mail an Kariv unter [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}). Nennen Sie nach Möglichkeit Ihren Namen, die Bestellnummer, die Uhr und eine verlässliche Kontaktmöglichkeit. Eine Begründung ist nicht erforderlich. Wir bestätigen Ihre Erklärung, leiten sie an Ihren Händler weiter und koordinieren die Rücksendeanweisungen. Für einen gesetzlichen Widerruf ist keine vorherige Zustimmung des Händlers erforderlich.

## 2. Rücksendung der Uhr

Senden Sie die Uhr innerhalb von 14 Tagen nach Ihrem Widerruf zurück. Ihre Bestellbestätigung nennt den Verkäufer. Die Uhr geht direkt an diesen Händler zurück. Verwenden Sie die Rücksendeadresse Ihrer Bestellung oder lassen Sie diese umgehend von Kariv bestätigen, auch bei grenzüberschreitenden Rücksendungen. Karivs Firmensitz ist keine Rücksendeadresse.

Nutzen Sie einen nachverfolgbaren, angemessen versicherten Versand, verpacken Sie die Uhr sicher und bewahren Sie den Einlieferungsbeleg auf. Senden Sie Box, Papiere, Zertifikate, Garantiekarte, Ersatzglieder und weitere mitgelieferte Gegenstände nach Möglichkeit mit zurück. Das Fehlen der äußeren Originalverpackung allein beseitigt ein gesetzliches Widerrufsrecht nicht; fehlende Lieferbestandteile oder vermeidbare Schäden können sich jedoch auswirken, soweit das Gesetz dies zulässt.

Sie dürfen die Uhr so prüfen, wie dies vernünftigerweise auch in einem Geschäft möglich wäre. Für einen Wertverlust aufgrund eines Umgangs, der über die Prüfung von Art, Eigenschaften und Funktionsweise hinausgeht, können Sie verantwortlich sein. Gesetzliche Rechte bei Mängeln oder einer von der Beschreibung abweichenden Ware bleiben unberührt.

**Lieferungen nach Deutschland.** Möchten Sie die Uhr nicht behalten, können Sie Ihren Widerruf innerhalb von 14 Tagen ab Erhalt beim Händler oder bei Kariv erklären. Sie tragen die unmittelbaren Kosten der Rücksendung an den verkaufenden Händler. Ist die Uhr mangelhaft oder weicht sie von der Beschreibung ab, wenden Sie sich vor der Rücksendung mit Ihrer Bestellnummer an den Händler oder an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}). Der Händler prüft die Reklamation, teilt Ihnen den Rücksendeweg mit und trägt bei einer berechtigten Reklamation die angemessenen Kosten des versicherten Rückversands. Ihre gesetzlichen Mängelrechte bestehen auch nach Ablauf der Widerrufsfrist fort.

**Andere Lieferziele.** Bei einem früheren Kauf mit einem anderen vereinbarten Lieferziel gelten die damaligen Lieferbedingungen. Bei einem Widerruf wegen Meinungsänderung trägt der Verbraucher die unmittelbaren Rücksendekosten nur, wenn darüber vor dem Kauf informiert wurde und der Verkäufer die Kosten nicht übernimmt. Bei einem anerkannten Mangel, einer Falschbeschreibung oder einem Verkäuferfehler trägt der verantwortliche gewerbliche Verkäufer die angemessenen Rücksendekosten. Fragen Sie Kariv vor einer grenzüberschreitenden Rücksendung einer hochwertigen Uhr nach der richtigen Händleradresse und geeigneter Versicherung.

### Bestellungen mit Kariv Käuferschutz

Bei geschützten Bestellungen beginnt die 14-tägige Prüffrist mit der bestätigten Zustellung. Sie können den Empfang, die Übereinstimmung mit der Beschreibung und die Echtheit bestätigen und damit eine frühere Händlerauszahlung ermöglichen. Melden Sie ein Problem innerhalb der Frist auf Ihrer geschützten Bestellseite für Gäste oder im Kundenkonto. Ein offener Fall hält die Auszahlung bis zur Klärung an. Haben Sie keinen Zugang zur Bestellung, kontaktieren Sie Kariv mit der Bestellnummer. Für den gesetzlichen Widerruf genügt auch die Mitteilung per E-Mail an Kariv oder den Händler. Ohne offenen Fall kann Kariv nach Fristablauf und den erforderlichen Prüfungen auszahlen. Für ältere Bestellungen gelten die damals bestätigten Zahlungsbedingungen. Ihre gesetzlichen Rechte bestehen fort.

## 3. Zeitpunkt und Art der Erstattung

Bei einem wirksamen Widerruf sind die gesetzlich geschuldeten Beträge einschließlich der Kosten der günstigsten für die ursprüngliche Bestellung angebotenen Standardlieferung unverzüglich und spätestens 14 Tage nach Eingang der Widerrufserklärung zu erstatten. Der Verkäufer kann die Erstattung zurückhalten, bis die Uhr eingegangen ist oder Sie den Rückversand nachweisen, je nachdem, was zuerst eintritt. Eine vollständige Erstattung erfolgt, sofern kein rechtmäßiger Abzug anfällt; ein Umgang über die notwendige Prüfung hinaus kann zu einem gesetzlich zulässigen Abzug wegen Wertverlusts führen.

Bei einer früheren Bestellung mit direkter Zahlung an einen Händler ist dieser für die Erstattung verantwortlich. Kariv unterstützt Sie bei der Klärung. Solange Kariv den Kaufpreis noch zurückhält, koordiniert Kariv eine berechtigte Erstattung aus diesen Mitteln. Eine bereits erfolgte Händlerauszahlung berührt Ihre gesetzlichen Ansprüche gegenüber dem Verkäufer nicht. Die Erstattung erfolgt ohne zusätzliche Erstattungsgebühren über den ursprünglichen Zahlungsweg, sofern nicht ausdrücklich etwas anderes vereinbart wird. Mehrkosten einer höherwertigen Versandart werden nur erstattet, wenn dies gesetzlich vorgeschrieben ist. Die Gutschrift einer bereits veranlassten Erstattung kann beim Zahlungsdienstleister oder der Bank zusätzliche Zeit benötigen.

## 4. Mangelhafte, beschädigte oder falsch beschriebene Uhren

Trifft eine Uhr beschädigt, mangelhaft, unvollständig, nicht echt oder wesentlich abweichend vom Angebot ein, kontaktieren Sie uns zeitnah mit Bestellnummer, Fotos und einer klaren Beschreibung. Eröffnen Sie bei einer Bestellung mit Kariv Käuferschutz während der Prüffrist zusätzlich einen Fall auf der Bestellseite, damit Kariv die Auszahlung bis zur Klärung anhält. Diese Frist verkürzt keine zwingenden Ansprüche gegen den Verkäufer. Vermeiden Sie bis zur Klärung weitere Nutzung oder Veränderungen. Kariv koordiniert die Rücksendeadresse des Händlers und je nach Fall Prüfung, Reparatur, Ersatz, Preisminderung oder Erstattung mit dem verantwortlichen Verkäufer. Angemessene Rücksendekosten bei einem berechtigten Mangel oder Verkäuferfehler werden dem Verbraucher nicht auferlegt.

## 5. Ausnahmen

Das Widerrufsrecht ist nur ausgeschlossen, soweit das Gesetz dies erlaubt—beispielsweise bei einem tatsächlich nach Ihren Vorgaben personalisierten Artikel. Der Hinweis „Final Sale“ setzt zwingende Verbraucherrechte nicht außer Kraft.

## 6. Fragen

Kontaktieren Sie [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}), bevor Sie einen hochwertigen Artikel zurücksenden. Diese Richtlinie beschränkt keine Rechte, die gesetzlich nicht ausgeschlossen werden dürfen.`,
});

const WARRANTY_POLICY = createLegalPage({
  slug: 'warranty-policy',
  titleEn: 'Warranty',
  titleDe: 'Garantie',
  descriptionEn: 'Your statutory rights against the dealer selling your watch, additional warranties and how to make a claim.',
  descriptionDe: 'Ihre gesetzlichen Rechte gegenüber dem Händler, der die Uhr verkauft, zusätzliche Garantien und der Ablauf einer Reklamation.',
  contentEn: `## 1. Your legal guarantee

Consumers who buy goods from a professional seller in the EU have a legal guarantee that the goods conform to the contract. This protection is separate from any manufacturer or commercial warranty and cannot be reduced by it. The applicable period and remedies are determined by mandatory law; under EU rules, consumers generally receive a minimum two-year legal guarantee from delivery. Special rules may apply to second-hand goods where national law permits a shorter period expressly agreed at purchase, but never less than the mandatory minimum.

The professional seller identified in your order is responsible for the legal guarantee. If a watch is defective or does not match the agreed description, the available remedies may include repair or replacement without charge and, where the legal conditions are met, a price reduction or termination and refund.

You may contact the dealer directly about a defect or ask Kariv to put you in touch. For earlier orders, check the seller named on your order confirmation and the terms that applied at purchase.

## 2. Manufacturer and commercial warranties

Kariv Glamour is not an authorised dealer or service centre of the watch manufacturers shown on this website. Any remaining manufacturer warranty depends on the manufacturer's terms and the documentation for that specific watch, including duration, territory and transferability. A warranty card or brand name alone does not confirm current coverage. Ask for the relevant documents before purchase.

A separate commercial warranty applies only where explicitly offered with its provider, duration, coverage and exclusions. Listing review is not a commercial warranty. A commercial warranty never replaces mandatory legal rights against the seller.

## 3. Condition and ordinary wear

Pre-owned and vintage watches are sold with the condition, age, service history and known imperfections disclosed in the listing. Normal wear consistent with that description, expected ageing, routine servicing, battery replacement, damage caused by misuse, impact, water exposure beyond the stated rating, magnetism, unauthorised work or modifications is not itself a conformity defect. This does not exclude a defect that existed at delivery or a fact the seller failed to disclose.

## 4. Making a claim

Contact [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) with the order number, a description of the issue, photographs or video and any relevant service report. Do not arrange third-party repairs before the seller has had a reasonable opportunity to assess the claim, except where urgent action is necessary to prevent further damage. We will coordinate the next steps with the responsible seller.

Nothing in this policy limits non-excludable consumer rights.`,
  contentDe: `## 1. Ihre gesetzliche Gewährleistung

Verbraucher, die in der EU Waren von einem gewerblichen Verkäufer kaufen, haben einen gesetzlichen Anspruch darauf, dass die Ware dem Vertrag entspricht. Dieser Schutz besteht unabhängig von einer Hersteller- oder gewerblichen Garantie und kann durch diese nicht eingeschränkt werden. Frist und Rechtsbehelfe richten sich nach dem zwingenden Recht; nach EU-Recht besteht grundsätzlich eine gesetzliche Gewährleistung von mindestens zwei Jahren ab Lieferung. Für gebrauchte Waren können besondere Regeln gelten, wenn nationales Recht eine beim Kauf ausdrücklich vereinbarte kürzere Frist zulässt, jedoch niemals unterhalb des zwingenden Mindestschutzes.

Für die gesetzliche Gewährleistung ist der in Ihrer Bestellung ausgewiesene gewerbliche Verkäufer verantwortlich. Ist eine Uhr mangelhaft oder entspricht sie nicht der vereinbarten Beschreibung, können je nach gesetzlichen Voraussetzungen kostenlose Reparatur oder Ersatz sowie gegebenenfalls Preisminderung oder Vertragsbeendigung und Erstattung verlangt werden.

Bei einem Mangel können Sie sich direkt an den Händler wenden oder Kariv um Unterstützung bei der Kontaktaufnahme bitten. Bei früheren Bestellungen entnehmen Sie den Verkäufer und die beim Kauf geltenden Bedingungen Ihrer Bestellbestätigung.

## 2. Hersteller- und gewerbliche Garantien

Kariv Glamour ist kein autorisierter Händler und kein Servicezentrum der auf dieser Website gezeigten Uhrenhersteller. Eine verbleibende Herstellergarantie richtet sich nach den Herstellerbedingungen und den Unterlagen der konkreten Uhr, einschließlich Laufzeit, Gebiet und Übertragbarkeit. Eine Garantiekarte oder ein Markenname allein bestätigt keinen aktuellen Garantieschutz. Fordern Sie vor dem Kauf die entsprechenden Unterlagen an.

Eine gesonderte gewerbliche Garantie gilt nur bei ausdrücklichem Angebot mit Angaben zu Garantiegeber, Laufzeit, Umfang und Ausschlüssen. Eine Angebotsprüfung ist keine gewerbliche Garantie. Eine gewerbliche Garantie ersetzt niemals zwingende gesetzliche Ansprüche gegen den Verkäufer.

## 3. Zustand und gewöhnliche Abnutzung

Gebrauchte und Vintage-Uhren werden mit dem im Angebot beschriebenen Zustand, Alter, Wartungsverlauf und bekannten Gebrauchsspuren verkauft. Normale, der Beschreibung entsprechende Abnutzung, zu erwartende Alterung, übliche Wartung, Batteriewechsel sowie Schäden durch Fehlgebrauch, Stoß, Wassereinwirkung über die angegebene Dichtigkeit hinaus, Magnetismus, nicht autorisierte Eingriffe oder Veränderungen stellen für sich genommen keinen Vertragsmangel dar. Ein bei Lieferung vorhandener oder vom Verkäufer nicht offengelegter Mangel bleibt davon unberührt.

## 4. Anspruch geltend machen

Kontaktieren Sie [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) mit Bestellnummer, Fehlerbeschreibung, Fotos oder Video und gegebenenfalls einem Servicebericht. Lassen Sie keine Reparatur durch Dritte durchführen, bevor der Verkäufer eine angemessene Gelegenheit zur Prüfung hatte, außer eine dringende Maßnahme ist erforderlich, um weiteren Schaden zu verhindern. Wir koordinieren die nächsten Schritte mit dem verantwortlichen Verkäufer.

Diese Richtlinie beschränkt keine unabdingbaren Verbraucherrechte.`,
});

const TERMS_POLICY = createLegalPage({
  slug: 'terms-and-conditions',
  titleEn: 'Terms & Conditions',
  titleDe: 'Allgemeine Geschäftsbedingungen',
  descriptionEn: 'Who sells the watch, what Kariv provides as marketplace operator and which terms apply to dealer purchases.',
  descriptionDe: 'Wer die Uhr verkauft, welche Leistungen Kariv als Marktplatzbetreiber erbringt und was beim Kauf vom Händler gilt.',
  contentEn: `## 1. Scope and operator

These terms govern use of the Kariv Glamour website, customer accounts and transactions completed through the platform. The platform is operated by the company identified above. Product-specific terms shown in a listing or order confirmation form part of the transaction. If a mandatory consumer rule conflicts with these terms, the mandatory rule prevails.

## 2. Marketplace and seller identity

Kariv Glamour s.r.o. operates the marketplace. Each listing identifies the independent professional dealer offering the watch. Your purchase contract is with that dealer, who is responsible for the description and condition of the watch, delivery, returns, refunds and statutory remedies for defects. Kariv provides the marketplace services described below. For purchases already made, the contract and the seller identified on your order confirmation continue to apply.

Kariv acts as intermediary, forwards your order to the dealer and helps with questions about your purchase. Approval of a seller account is permission to use the marketplace, not manufacturer authorisation or authentication of every watch they list. Kariv is not affiliated with, endorsed by, sponsored by or an authorised dealer of the watch manufacturers shown here.

## 3. Accounts and eligibility

You may shop and order as a guest. Creating an account is optional. You must provide accurate, current information, protect your login credentials and promptly report unauthorised account use. You must be legally capable of entering the transaction. We may request identity, address, source-of-funds or other compliance information where reasonably necessary for fraud prevention, sanctions checks, payment security or legal obligations.

## 4. Listings, condition and availability

Watches may be new, pre-owned or vintage. Read the entire listing, including condition, measurements, year, service history, scope of delivery, box and papers, warranty, seller identity, shipping availability and photographs. Minor colour or scale differences can occur between screens and physical products. A reference to an estimated production year or service history is not a guarantee unless expressly stated.

You can review and edit your details before submitting your order. By selecting **“Place order with obligation to pay”**, you make a binding purchase from the named dealer. The sale contract with that dealer takes effect when the order is successfully placed. Kariv displays the confirmation with the order reference and sends it to your email address. Keep the confirmation and, for guest orders, your private order link.

## 5. Prices, taxes and payment

Before ordering, you see the total price in euros, including VAT and all agreed services. Insured shipping to Germany is free. See [Shipping Information](/legal/shipping-policy) for possible import duties.

Kariv issues the invoice in the dealer’s name and on the dealer’s behalf. Pay by **bank transfer in euros after receiving the invoice and before dispatch**. No amount is debited at checkout. Once reviewed and released, the invoice appears in your order details. The **24-hour** payment period starts when the invoice is released. The exact deadline appears in your order.

The dealer remains the seller. Kariv Glamour s.r.o. receives payment as intermediary for the dealer. Use only the payment details on the released invoice in your order. If you receive different payment instructions or the deadline has passed, contact [customer service](/customer-service) before making any transfer.

**Earlier enquiries and orders.** Earlier non-binding availability enquiries remain non-binding. They do not automatically become orders or create a duty to pay. You may still accept an offer made in response to such an enquiry by paying under its terms. Existing orders retain the payment terms and deadlines agreed when the contract was made.

Buyers pay no fee on purchases with [Kariv Buyer Protection](/buyer-protection). Kariv Glamour s.r.o. holds the purchase price until the conditions for paying the selling dealer are met. From confirmed delivery, you have up to 14 days to check the watch, its authenticity and its conformity with the listing. After inspection you can confirm receipt and conformity with the listing and expressly agree to payment to permit earlier release. Otherwise, payout may proceed after the period ends and the required checks are complete. A timely dispute holds the funds until resolution. Payments arranged privately with a seller are outside Kariv Buyer Protection.

## 6. Delivery, inspection, returns and defects

Delivery is governed by the [Shipping Information](/legal/shipping-policy). Withdrawal, returns and refunds are governed by the [Returns & Refunds Policy](/legal/returns-refund-policy). Legal conformity rights and any additional warranty are explained in the [Warranty Policy](/legal/warranty-policy). Inspect the watch promptly after delivery and preserve all packaging and supplied items during the applicable return or dispute period.

## 7. Authentication and brand status

Sellers must offer authentic watches, accurately describe their condition and disclose known modifications or replacement parts. Counterfeit watches and components bearing counterfeit trademarks are prohibited. Kariv's listing review assesses submitted information; it is not physical authentication or manufacturer certification. A claim of inspection or authentication must be supported by documentation for the specific watch. See the [Authenticity Disclaimer](/legal/authenticity-disclaimer). Brand names and trademarks identify products and do not imply a manufacturer relationship; see the [Brand Disclaimer](/legal/brand-disclaimer).

## 8. Prohibited conduct

You may not misuse the platform, submit false information, interfere with security, scrape or copy protected content without permission, evade fees, manipulate reviews, infringe intellectual-property rights, use another person’s payment or identity information, or move a protected transaction off-platform to avoid safeguards. We may restrict or suspend access where reasonably necessary to protect users, investigate suspected abuse or comply with law.

## 9. Intellectual property

The Kariv Glamour website, layout, original text, graphics, software and house branding are protected by applicable intellectual-property laws. Product trademarks remain the property of their respective owners. A limited right to use the website for personal shopping is granted; no ownership rights are transferred.

## 10. Availability and liability

We work to keep the service secure and available but cannot promise uninterrupted or error-free access. Nothing in these terms excludes liability for fraud, wilful misconduct, death or personal injury caused by negligence, breach of mandatory consumer law, or any liability that cannot legally be limited. Subject to those rights, each party is responsible for losses that were reasonably foreseeable from its breach; Kariv Glamour is not responsible for an independent seller’s acts beyond the extent imposed by law or an expressly stated buyer-protection commitment.

## 11. Governing law and consumer disputes

These terms are governed by Czech law. If you are a consumer, this choice does not deprive you of mandatory protection under the law of your habitual country of residence. Courts with jurisdiction under applicable consumer and civil-procedure rules may hear disputes.

Please contact [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) first so we can try to resolve a complaint. Consumers may also seek out-of-court resolution from the Czech Trade Inspection Authority (Česká obchodní inspekce), the Czech consumer ADR body: [coi.gov.cz](https://coi.gov.cz/en/alternative-dispute-resolution/).

## 12. Changes and contact

We may update these terms prospectively for legal, security or service changes. The version accepted for an order continues to govern that order unless the law requires otherwise. Questions can be sent to [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).`,
  contentDe: `## 1. Geltungsbereich und Betreiber

Diese Bedingungen regeln die Nutzung der Kariv-Glamour-Website, der Kundenkonten und der über die Plattform abgeschlossenen Transaktionen. Betreiber ist das oben genannte Unternehmen. Produktspezifische Bedingungen im Angebot oder in der Bestellbestätigung werden Bestandteil der Transaktion. Widerspricht eine zwingende Verbraucherschutzvorschrift diesen Bedingungen, geht die zwingende Vorschrift vor.

## 2. Marktplatz und Verkäuferidentität

Kariv Glamour s.r.o. betreibt den Marktplatz. Jedes Angebot nennt den unabhängigen gewerblichen Händler, der die Uhr anbietet. Mit diesem Händler schließen Sie den Kaufvertrag. Er ist für Beschreibung und Zustand der Uhr, Lieferung, Rückgaben, Erstattungen und gesetzliche Mängelansprüche verantwortlich. Kariv erbringt die nachstehend beschriebenen Marktplatzdienste. Für bereits getätigte Käufe bleiben der geschlossene Vertrag und der in der Bestellbestätigung genannte Verkäufer maßgeblich.

Kariv vermittelt zwischen Käufern und Händlern. Kariv leitet Ihre Bestellung an den Händler weiter und unterstützt Sie bei Fragen zum Kauf. Die Freigabe eines Verkäuferkontos ist eine Erlaubnis zur Marktplatznutzung, keine Herstellerautorisierung oder Echtheitsbestätigung jeder angebotenen Uhr. Kariv ist mit den gezeigten Uhrenherstellern weder verbunden noch von ihnen unterstützt oder gesponsert und ist kein autorisierter Händler dieser Hersteller.

## 3. Konten und Teilnahmeberechtigung

Sie können auch als Gast bestellen. Ein Kundenkonto ist freiwillig. Sie müssen richtige und aktuelle Angaben machen, Ihre Zugangsdaten schützen und eine unbefugte Kontonutzung unverzüglich melden. Sie müssen rechtlich zum Abschluss der Transaktion befugt sein. Soweit dies für Betrugsprävention, Sanktionsprüfung, Zahlungssicherheit oder gesetzliche Pflichten vernünftigerweise erforderlich ist, können wir Identitäts-, Adress-, Herkunftsnachweise für Gelder oder andere Compliance-Informationen anfordern.

## 4. Angebote, Zustand und Verfügbarkeit

Uhren können neu, gebraucht oder vintage sein. Lesen Sie das gesamte Angebot, insbesondere Zustand, Maße, Jahr, Wartungsverlauf, Lieferumfang, Box und Papiere, Garantie, Verkäuferidentität, Versandmöglichkeiten und Fotos. Zwischen Bildschirmdarstellung und physischem Produkt können geringe Farb- oder Größenabweichungen entstehen. Eine Angabe zum geschätzten Herstellungsjahr oder Wartungsverlauf ist nur verbindlich, wenn dies ausdrücklich erklärt wird.

Im Checkout können Sie Ihre Angaben prüfen und vor dem Absenden ändern. Mit **„Zahlungspflichtig bestellen“** kaufen Sie die ausgewählte Uhr verbindlich beim genannten Händler. Der Kaufvertrag kommt bei erfolgreicher Bestellung mit diesem Händler zustande. Kariv zeigt die Bestellbestätigung mit der Bestellreferenz an und sendet sie an die angegebene E-Mail-Adresse. Bewahren Sie die Bestätigung und bei einer Gastbestellung den privaten Bestelllink auf.

## 5. Preise, Steuern und Zahlung

Vor der Bestellung sehen Sie den Gesamtpreis der Uhr in Euro einschließlich Umsatzsteuer und aller vereinbarten Leistungen. Der versicherte Versand nach Deutschland ist kostenlos. Hinweise zu möglichen Einfuhrabgaben finden Sie in den [Versandinformationen](/legal/shipping-policy).

Kariv stellt die Rechnung im Namen und für Rechnung des Händlers aus. Sie bezahlen per **Banküberweisung in Euro nach Erhalt der Rechnung und vor dem Versand**. Bei der Bestellung wird kein Betrag abgebucht. Nach Prüfung und Freigabe finden Sie die Rechnung in Ihren Bestelldetails. Die Zahlungsfrist von **24 Stunden** beginnt mit der Rechnungsfreigabe. Die genaue Frist steht in Ihrer Bestellung.

Der Händler bleibt Verkäufer. Kariv Glamour s.r.o. nimmt die Zahlung als Vermittlerin für den Händler entgegen. Verwenden Sie ausschließlich die Zahlungsdaten der freigegebenen Rechnung in Ihrer Bestellung. Bei abweichenden Zahlungsaufforderungen oder einer abgelaufenen Zahlungsfrist wenden Sie sich vor jeder Überweisung an den [Kundenservice](/customer-service).

**Frühere Anfragen und Bestellungen.** Bereits gestellte unverbindliche Verfügbarkeitsanfragen bleiben unverbindlich. Sie führen weder zu einer automatischen Bestellung noch zu einer Zahlungspflicht. Ein zu einer solchen Anfrage erteiltes Angebot können Sie weiterhin zu den darin genannten Bedingungen durch Zahlung annehmen. Für bestehende Bestellungen gelten die bei Vertragsschluss vereinbarten Zahlungsbedingungen und Fristen.

Bei Käufen mit [Kariv Käuferschutz](/buyer-protection) fällt für Käufer keine Schutzgebühr an. Kariv Glamour s.r.o. hält den Kaufpreis bis zur Freigabe an den verkaufenden Händler zurück. Ab bestätigter Zustellung haben Sie bis zu 14 Tage Zeit, die Uhr, ihre Echtheit und die Übereinstimmung mit der Beschreibung zu prüfen. Wenn Sie nach der Prüfung den Erhalt und die Übereinstimmung mit dem Angebot bestätigen und der Auszahlung ausdrücklich zustimmen, kann Kariv den Händler früher auszahlen. Andernfalls kann Kariv nach Fristende und den erforderlichen Kontrollen auszahlen. Ein innerhalb der Frist eröffneter Fall hält die Gelder bis zur Klärung zurück. Privat mit einem Verkäufer vereinbarte Zahlungen fallen außerhalb des Kariv Käuferschutzes.

## 6. Lieferung, Prüfung, Rückgabe und Mängel

Die Lieferung richtet sich nach den [Versandinformationen](/legal/shipping-policy). Widerruf, Rückgabe und Erstattung richten sich nach der [Rückgabe- und Erstattungsrichtlinie](/legal/returns-refund-policy). Gesetzliche Mängelrechte und zusätzliche Garantien werden in der [Garantierichtlinie](/legal/warranty-policy) erläutert. Prüfen Sie die Uhr nach Lieferung zeitnah und bewahren Sie während der geltenden Rückgabe- oder Streitfrist sämtliche Verpackungen und mitgelieferten Gegenstände auf.

## 7. Echtheitsprüfung und Markenstatus

Verkäufer müssen echte Uhren anbieten, deren Zustand zutreffend beschreiben und bekannte Veränderungen oder Ersatzteile offenlegen. Gefälschte Uhren und Komponenten mit gefälschten Markenkennzeichen sind verboten. Karivs Angebotsprüfung betrifft die eingereichten Informationen; sie ist keine physische Echtheitsprüfung oder Herstellerzertifizierung. Aussagen über eine Untersuchung oder Authentifizierung müssen mit Unterlagen zur konkreten Uhr belegt sein. Siehe [Echtheitserklärung](/legal/authenticity-disclaimer). Marken und Warenzeichen dienen der Produktidentifikation und bedeuten keine Herstellerbeziehung; siehe [Marken-Haftungsausschluss](/legal/brand-disclaimer).

## 8. Unzulässige Nutzung

Sie dürfen die Plattform nicht missbrauchen, falsche Angaben machen, Sicherheitsmaßnahmen beeinträchtigen, geschützte Inhalte ohne Erlaubnis automatisiert erfassen oder kopieren, Gebühren umgehen, Bewertungen manipulieren, Schutzrechte verletzen, Zahlungs- oder Identitätsdaten Dritter verwenden oder eine geschützte Transaktion zur Umgehung von Schutzmaßnahmen außerhalb der Plattform verlagern. Der Zugang kann eingeschränkt oder gesperrt werden, soweit dies zum Schutz der Nutzer, zur Untersuchung vermuteten Missbrauchs oder zur Rechtsbefolgung vernünftigerweise erforderlich ist.

## 9. Geistiges Eigentum

Website, Layout, Originaltexte, Grafiken, Software und Hausmarke von Kariv Glamour sind durch anwendbare Schutzrechte geschützt. Produktmarken bleiben Eigentum ihrer jeweiligen Inhaber. Sie erhalten ein begrenztes Recht zur persönlichen Nutzung der Website zum Einkauf; Eigentumsrechte werden nicht übertragen.

## 10. Verfügbarkeit und Haftung

Wir bemühen uns um einen sicheren und verfügbaren Dienst, können jedoch keinen unterbrechungs- oder fehlerfreien Zugang zusagen. Keine Bestimmung schließt die Haftung für Betrug, Vorsatz, Tod oder Körperverletzung aufgrund von Fahrlässigkeit, Verletzung zwingenden Verbraucherrechts oder sonstige gesetzlich nicht beschränkbare Haftung aus. Vorbehaltlich dieser Rechte haftet jede Partei für vernünftigerweise vorhersehbare Schäden aus ihrer Pflichtverletzung; für Handlungen eines unabhängigen Verkäufers haftet Kariv Glamour nur in dem gesetzlich vorgeschriebenen oder im Käuferschutz ausdrücklich zugesagten Umfang.

## 11. Anwendbares Recht und Verbraucherstreitigkeiten

Es gilt tschechisches Recht. Sind Sie Verbraucher, entzieht Ihnen diese Rechtswahl nicht den zwingenden Schutz des Rechts Ihres gewöhnlichen Aufenthaltslandes. Zuständig sind die Gerichte nach den anwendbaren Verbraucher- und Zivilverfahrensregeln.

Kontaktieren Sie bei Beschwerden zunächst [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}), damit wir eine Lösung versuchen können. Verbraucher können sich außerdem an die Tschechische Handelsinspektion (Česká obchodní inspekce) als tschechische Stelle für die außergerichtliche Streitbeilegung wenden: [coi.gov.cz](https://coi.gov.cz/en/alternative-dispute-resolution/).

## 12. Änderungen und Kontakt

Wir können diese Bedingungen für zukünftige Vorgänge aufgrund rechtlicher, sicherheitsbezogener oder dienstlicher Änderungen anpassen. Für eine Bestellung bleibt die bei Vertragsschluss akzeptierte Fassung maßgeblich, sofern das Gesetz nichts anderes verlangt. Fragen richten Sie an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).`,
});

const PRIVACY_POLICY = createLegalPage({
  slug: 'privacy-policy',
  titleEn: 'Privacy Policy',
  titleDe: 'Datenschutzerklärung',
  descriptionEn: 'How Kariv handles marketplace data, what your dealer receives to fulfil a sale and how to exercise your privacy rights.',
  descriptionDe: 'Wie Kariv Marktplatzdaten verarbeitet, welche Daten Ihr Händler für den Kauf erhält und welche Datenschutzrechte Ihnen zustehen.',
  contentEn: `## 1. Controller and contact

Kariv Glamour s.r.o. is the controller for personal data processed to operate this website and its marketplace services, except where a clearly identified seller or service provider acts as a separate controller. Questions and data-protection requests may be sent to [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).

## 2. Data we process

Depending on how you use the service, we may process:

- identity, account and contact data, including name, email, telephone number and authentication identifiers;
- billing, delivery and transaction data, including address, order history, payment status, escrow reference and proof of payment;
- dealer, listing and product data submitted by sellers;
- messages, customer-service requests, disputes, reviews and other communications;
- security and compliance data used to prevent fraud, verify users and satisfy legal obligations; and
- technical and usage data such as IP address, device/browser information, logs, cookie identifiers and consent preferences.

Please do not send unnecessary sensitive personal data. Payment providers and banks may process payment credentials directly under their own notices; Kariv Glamour does not need full card credentials where they are handled by those providers.

## 3. Purposes and legal bases

We process personal data when necessary to:

- create and secure accounts, display listings, form and perform contracts, process orders, coordinate payment, shipping, returns, disputes and customer support (GDPR Article 6(1)(b));
- meet tax, accounting, consumer-protection, sanctions, anti-fraud and other legal obligations (Article 6(1)(c));
- protect the platform, users and legal claims, improve services, administer approved dealers and prevent misuse where our legitimate interests do not override your rights (Article 6(1)(f)); and
- send optional marketing or use non-essential tracking when you have given consent (Article 6(1)(a)). You may withdraw consent at any time without affecting earlier lawful processing.

## 4. Recipients and service providers

Data is shared only where needed with the seller or buyer involved in a transaction and with providers supporting identity and authentication (including Clerk), database and storage services (including Supabase), hosting, security, communications, payment or banking, insurance, delivery, professional advice and customer support. It may also be disclosed to public authorities when required by law or necessary to establish, exercise or defend legal claims.

The dealer selling the watch receives the contact, order and delivery details needed to fulfil the sale. When the dealer uses those details to arrange delivery, handle a claim or meet its own legal duties, it acts as a separate controller. Its privacy notice explains that processing. Service providers acting for Kariv Glamour are subject to contractual data-protection duties.

## 5. International transfers

Some technology or service providers may process data outside the European Economic Area. Where required, we use an adequacy decision, approved standard contractual clauses or another lawful transfer mechanism and supplementary safeguards. Information about the applicable safeguard can be requested by email, subject to protection of confidential information.

## 6. Retention

We retain data only for as long as needed for the stated purpose. Account data is generally kept while the account is active; support, security and dispute records are kept for the period reasonably necessary to resolve the matter and protect legal claims. Transaction, tax and accounting records may be retained for the statutory period, which can be up to ten years where applicable. Consent records are retained as needed to demonstrate and manage your choice. Data is then deleted or anonymised unless continued retention is legally required.

## 7. Your rights

Subject to the GDPR and applicable exceptions, you may request access, correction, deletion, restriction, objection and data portability. You may object at any time to direct marketing and may withdraw consent. Where processing relies on legitimate interests, you may object on grounds relating to your situation. You also have rights relating to decisions based solely on automated processing that produce legal or similarly significant effects. Kariv Glamour does not intend to make such decisions without the safeguards required by law.

Send requests to [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}). We may need to verify your identity. We normally respond within one month, subject to lawful extensions for complex requests.

You may lodge a complaint with the Czech Office for Personal Data Protection (Úřad pro ochranu osobních údajů), Pplk. Sochora 27, 170 00 Praha 7, Czech Republic: [uoou.gov.cz](https://uoou.gov.cz/en). You may also contact the supervisory authority in your EU/EEA country of residence or work.

## 8. Cookies and local storage

The website uses cookies and similar storage for authentication, security, preferences and other purposes described in the [Cookie Policy](/legal/cookie-policy). Non-essential technologies are used only under an appropriate legal basis and, where required, after consent.

## 9. Security and children

We use proportionate technical and organisational safeguards, but no internet service can guarantee absolute security. The marketplace is not directed to children under 18, and we do not knowingly solicit their data for purchases.

## 10. Changes

We may update this notice when services, providers or legal requirements change. Material changes will be communicated appropriately.`,
  contentDe: `## 1. Verantwortlicher und Kontakt

Kariv Glamour s.r.o. ist Verantwortlicher für personenbezogene Daten, die zum Betrieb dieser Website und ihrer Marktplatzdienste verarbeitet werden, soweit nicht ein klar ausgewiesener Verkäufer oder Dienstleister als eigener Verantwortlicher handelt. Datenschutzfragen und Betroffenenanfragen richten Sie an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).

## 2. Verarbeitete Daten

Abhängig von Ihrer Nutzung können wir folgende Daten verarbeiten:

- Identitäts-, Konto- und Kontaktdaten wie Name, E-Mail-Adresse, Telefonnummer und Authentifizierungskennungen;
- Rechnungs-, Liefer- und Transaktionsdaten wie Adresse, angefragte Uhr, Status Ihrer Anfrage, Bestellverlauf, Zahlungsstatus, Treuhandreferenz und Zahlungsnachweis;
- Händler-, Angebots- und Produktdaten, die Verkäufer einstellen;
- Nachrichten, Kundenserviceanfragen, Streitfälle, Bewertungen und sonstige Kommunikation;
- Sicherheits- und Compliance-Daten zur Betrugsprävention, Nutzerprüfung und Erfüllung gesetzlicher Pflichten; sowie
- technische und Nutzungsdaten wie IP-Adresse, Geräte-/Browserinformationen, Protokolle, Cookie-Kennungen und Einwilligungspräferenzen.

Übermitteln Sie keine unnötigen sensiblen personenbezogenen Daten. Zahlungsdienstleister und Banken können Zahlungsdaten unmittelbar nach ihren eigenen Hinweisen verarbeiten; Kariv Glamour benötigt keine vollständigen Kartendaten, wenn diese durch solche Anbieter verarbeitet werden.

## 3. Zwecke und Rechtsgrundlagen

Wir verarbeiten personenbezogene Daten, soweit dies erforderlich ist, um:

- Konten zu erstellen und zu sichern, Angebote darzustellen, Verfügbarkeitsanfragen zu bearbeiten, Verträge anzubahnen und zu erfüllen sowie Bestellungen, Zahlung, Versand, Rückgabe, Streitfälle und Kundenservice abzuwickeln (Art. 6 Abs. 1 lit. b DSGVO);
- steuerliche, buchhalterische, verbraucherschutzrechtliche, sanktionsbezogene, betrugspräventive und sonstige gesetzliche Pflichten zu erfüllen (Art. 6 Abs. 1 lit. c);
- Plattform, Nutzer und Rechtsansprüche zu schützen, Dienste zu verbessern, zugelassene Händler zu verwalten und Missbrauch zu verhindern, sofern unsere berechtigten Interessen Ihre Rechte nicht überwiegen (Art. 6 Abs. 1 lit. f); und
- optionale Werbung zu versenden oder nicht erforderliche Tracking-Technologien einzusetzen, wenn Sie eingewilligt haben (Art. 6 Abs. 1 lit. a). Sie können die Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen.

## 4. Empfänger und Dienstleister

Daten werden nur soweit erforderlich mit dem an einer Transaktion beteiligten Verkäufer oder Käufer sowie mit Anbietern für Identität und Authentifizierung (einschließlich Clerk), Datenbank und Speicher (einschließlich Supabase), Hosting, Sicherheit, Kommunikation, Zahlung oder Bankdienstleistung, Versicherung, Lieferung, professionelle Beratung und Kundenservice geteilt. Eine Offenlegung an Behörden erfolgt, wenn sie gesetzlich vorgeschrieben oder zur Begründung, Ausübung oder Verteidigung von Rechtsansprüchen erforderlich ist.

Für die Verfügbarkeitsprüfung klären wir mit dem anbietenden Händler, ob die angefragte Uhr noch lieferbar ist. Der Händler, der die Uhr verkauft, erhält die für den Kauf erforderlichen Kontakt-, Bestell- und Lieferdaten. Wenn er damit die Lieferung organisiert, eine Reklamation bearbeitet oder eigene gesetzliche Pflichten erfüllt, handelt er als eigener Verantwortlicher. Seine Datenschutzhinweise erläutern diese Verarbeitung. Im Auftrag von Kariv Glamour handelnde Dienstleister unterliegen vertraglichen Datenschutzpflichten.

## 5. Internationale Übermittlungen

Einige Technologie- oder Dienstleistungsanbieter können Daten außerhalb des Europäischen Wirtschaftsraums verarbeiten. Soweit erforderlich, nutzen wir einen Angemessenheitsbeschluss, genehmigte Standardvertragsklauseln oder einen anderen zulässigen Übermittlungsmechanismus sowie ergänzende Schutzmaßnahmen. Informationen zur anwendbaren Garantie können per E-Mail angefordert werden, vorbehaltlich des Schutzes vertraulicher Informationen.

## 6. Speicherdauer

Wir speichern Daten nur so lange, wie es für den genannten Zweck erforderlich ist. Kontodaten werden grundsätzlich während der aktiven Kontonutzung aufbewahrt; Support-, Sicherheits- und Streitfalldaten so lange, wie dies zur Klärung und zum Schutz von Rechtsansprüchen vernünftigerweise erforderlich ist. Transaktions-, Steuer- und Buchhaltungsdaten können für die gesetzliche Frist gespeichert werden, die gegebenenfalls bis zu zehn Jahre beträgt. Einwilligungsnachweise werden so lange aufbewahrt, wie dies zum Nachweis und zur Verwaltung Ihrer Wahl erforderlich ist. Danach werden Daten gelöscht oder anonymisiert, sofern keine weitere gesetzliche Aufbewahrungspflicht besteht.

## 7. Ihre Rechte

Nach Maßgabe der DSGVO und ihrer Ausnahmen können Sie Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Datenübertragbarkeit verlangen. Sie können Direktwerbung jederzeit widersprechen und eine Einwilligung widerrufen. Beruht die Verarbeitung auf berechtigten Interessen, können Sie aus Gründen Ihrer besonderen Situation widersprechen. Sie haben außerdem Rechte bei ausschließlich automatisierten Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung. Kariv Glamour beabsichtigt keine solchen Entscheidungen ohne die gesetzlich erforderlichen Schutzmaßnahmen.

Anfragen richten Sie an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}). Wir können einen Identitätsnachweis verlangen. Die Antwort erfolgt grundsätzlich innerhalb eines Monats; bei komplexen Anfragen sind gesetzliche Verlängerungen möglich.

Sie können sich bei der tschechischen Datenschutzbehörde (Úřad pro ochranu osobních údajů), Pplk. Sochora 27, 170 00 Praha 7, Tschechische Republik, beschweren: [uoou.gov.cz](https://uoou.gov.cz/en). Alternativ können Sie die Aufsichtsbehörde in Ihrem EU-/EWR-Wohn- oder Arbeitsland kontaktieren.

## 8. Cookies und lokale Speicherung

Die Website verwendet Cookies und ähnliche Speichertechnologien für Authentifizierung, Sicherheit, Präferenzen und weitere in der [Cookie-Richtlinie](/legal/cookie-policy) beschriebene Zwecke. Nicht erforderliche Technologien werden nur auf geeigneter Rechtsgrundlage und, soweit vorgeschrieben, nach Einwilligung eingesetzt.

## 9. Sicherheit und Minderjährige

Wir setzen angemessene technische und organisatorische Schutzmaßnahmen ein; kein Internetdienst kann jedoch absolute Sicherheit garantieren. Der Marktplatz richtet sich nicht an Personen unter 18 Jahren, und wir fordern deren Daten nicht wissentlich für Käufe an.

## 10. Änderungen

Wir können diesen Hinweis anpassen, wenn sich Dienste, Anbieter oder rechtliche Anforderungen ändern. Wesentliche Änderungen werden angemessen mitgeteilt.`,
});

const COOKIE_POLICY = createLegalPage({
  slug: 'cookie-policy',
  titleEn: 'Cookie Policy',
  titleDe: 'Cookie-Richtlinie',
  descriptionEn: 'Information about cookies, local storage and consent choices on Kariv Glamour.',
  descriptionDe: 'Informationen zu Cookies, lokaler Speicherung und Einwilligungsoptionen bei Kariv Glamour.',
  contentEn: `## What cookies are

Cookies and similar technologies help a website remember information on your device. Some are used only during a visit; others remain until they expire or you delete them.

## How we use them

- **Essential cookies** keep the website secure and support sign-in, the shopping cart, checkout and your cookie choice.
- **Preference storage** remembers settings you choose, such as language and appearance.
- **Optional cookies** help us understand visits and measure the effectiveness of advertising. We use these only with your consent.

We currently use Google Ads for optional advertising measurement. Its tag is not loaded unless you accept optional cookies. Service providers may process information under their own privacy notices.

## Your choices

Optional cookies are off by default. You can accept or reject them in the cookie banner, and change your choice at any time using **Cookie settings** in the footer. Closing or ignoring the banner does not count as consent. Rejecting optional cookies does not prevent you from shopping or checking out.

You can also manage or delete cookies in your browser. Blocking essential cookies may affect sign-in, the cart or checkout. Withdrawing consent does not affect processing that took place while it was valid.

## More information

For information about personal data, see our [Privacy Policy](/legal/privacy-policy). Questions can be sent to [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).`,
  contentDe: `## Was Cookies sind

Cookies und ähnliche Technologien helfen einer Website, Informationen auf Ihrem Gerät zu speichern. Manche werden nur während eines Besuchs verwendet; andere bleiben bestehen, bis sie ablaufen oder gelöscht werden.

## Wofür wir sie verwenden

- **Notwendige Cookies** unterstützen den sicheren Betrieb der Website, die Anmeldung, den Warenkorb, den Checkout und die Speicherung Ihrer Cookie-Auswahl.
- **Gespeicherte Einstellungen** merken sich Ihre Auswahl, etwa Sprache und Darstellung.
- **Optionale Cookies** helfen uns, Besuche zu verstehen und die Wirksamkeit von Werbung zu messen. Wir verwenden sie nur mit Ihrer Einwilligung.

Derzeit nutzen wir Google Ads zur optionalen Werbemessung. Das Tag wird erst geladen, wenn Sie optionale Cookies akzeptieren. Dienstleister können Daten gemäß ihren eigenen Datenschutzhinweisen verarbeiten.

## Ihre Auswahl

Optionale Cookies sind zunächst deaktiviert. Sie können sie im Cookie-Banner akzeptieren oder ablehnen und Ihre Auswahl jederzeit über **Cookie-Einstellungen** im Footer ändern. Das Schließen oder Ignorieren des Banners gilt nicht als Einwilligung. Eine Ablehnung hindert Sie nicht am Einkaufen oder am Checkout.

Sie können Cookies auch in Ihrem Browser verwalten oder löschen. Das Blockieren notwendiger Cookies kann Anmeldung, Warenkorb oder Checkout beeinträchtigen. Ein Widerruf der Einwilligung berührt nicht die Verarbeitung, die während ihrer Gültigkeit stattgefunden hat.

## Weitere Informationen

Informationen zu personenbezogenen Daten finden Sie in unserer [Datenschutzerklärung](/legal/privacy-policy). Fragen richten Sie an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).`,
});

const AUTHENTICITY_POLICY = createLegalPage({
  slug: 'authenticity-disclaimer',
  titleEn: 'Authenticity Disclaimer',
  titleDe: 'Echtheitserklärung',
  descriptionEn: 'What listing review means, how to check watch documentation, and how to report an authenticity concern.',
  descriptionDe: 'Was eine Angebotsprüfung bedeutet, wie Sie Uhrendokumente prüfen und Echtheitsbedenken melden können.',
  contentEn: `## 1. Authentic watches and accurate listings

24kariv.com is operated by Kariv Glamour s.r.o., an independent watch marketplace. Each watch is listed and sold by an independent professional dealer approved to use the marketplace. Every seller must offer authentic watches, describe them accurately and be able to support their claims. Counterfeit watches and components bearing counterfeit trademarks are not permitted. Kariv Glamour has no affiliation, endorsement, sponsorship or authorised-dealer relationship with the watch manufacturers shown on this website.

## 2. What listing review means

Kariv reviews the information submitted for a listing. A listing marked **Verified** or **Listing information reviewed** means that its submitted information has been reviewed. It does not mean that Kariv has physically inspected the watch, examined its movement or certified its authenticity. Approval of a seller account is also separate from authentication of a particular watch.

Physical authentication is not automatically included with a listing or purchase. If an individual watch is described as inspected, authenticated or certified, the claim must be supported by documentation identifying the watch, the person or organisation that performed the work, its date and its scope. Ask the seller for that documentation before purchase. An independent assessment is not manufacturer approval, and Kariv does not issue certificates on a manufacturer's behalf.

Sellers must own the watches they list and retain records supporting ownership, provenance and any authenticity or inspection claims they make. A business may carry out its own checks or use an independent specialist; this must not be presented as an inspection by Kariv. Supporting records retained by a seller are not automatically included in the sale. The listing must identify which original papers, certificates or other documents will accompany the watch. Relevant evidence can be requested before purchase, with personal information appropriately protected.

## 3. Originality, service parts and modifications

An authentic watch is not necessarily unchanged since manufacture. Vintage and pre-owned watches may contain service replacements, aftermarket parts or later customisation. Sellers must clearly disclose known replacement parts, refinishing, diamond setting and other modifications, and must not describe aftermarket work as factory-original or manufacturer-approved. Disclosure of a modification does not make a counterfeit watch or counterfeit component acceptable.

Box, papers, warranty cards, receipts and service records can support provenance but do not establish authenticity or the originality of every component on their own. Their issuer and the items actually included must be clear. Manufacturer warranty and service eligibility depend on the manufacturer's own terms; see the [Warranty Policy](/legal/warranty-policy).

## 4. Before you buy

Read the description, photographs, condition, reference, dimensions, service history, disclosed modifications and scope of delivery together. Ask the identified seller about gaps or inconsistencies and request further photographs or documents where needed. Listing review does not replace examination of the physical watch. See our [review process](/authentication) for the distinction between listing review and documented inspection.

## 5. If you have a concern

If you reasonably believe a delivered watch is inauthentic or materially different from the listing, do not wear, open, resize, repair or alter it. Keep all packaging and contact [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) promptly with the order number, photographs and the basis for your concern. We may request independent inspection and will apply the relevant buyer-protection, return and legal-conformity rights.

Keep supporting documents and communications. The [Returns & Refunds Policy](/legal/returns-refund-policy) explains how to raise an issue. An order's buyer-protection period does not shorten mandatory rights against the seller. This disclaimer does not exclude liability for fraud or misrepresentation and does not limit mandatory consumer rights.`,
  contentDe: `## 1. Echte Uhren und zutreffende Angebote

24kariv.com wird von Kariv Glamour s.r.o. als unabhängigem Uhrenmarktplatz betrieben. Jede Uhr wird von einem unabhängigen gewerblichen Händler angeboten und verkauft, den Kariv für den Marktplatz zugelassen hat. Alle Verkäufer müssen echte Uhren anbieten, diese zutreffend beschreiben und ihre Angaben belegen können. Gefälschte Uhren und Komponenten mit gefälschten Markenkennzeichen sind nicht zugelassen. Kariv Glamour ist mit den gezeigten Uhrenherstellern weder verbunden noch von ihnen unterstützt oder gesponsert und ist kein autorisierter Händler dieser Hersteller.

## 2. Was eine Angebotsprüfung bedeutet

Kariv prüft die zu einem Angebot eingereichten Informationen. Die Kennzeichnung **Verified** oder **Angebotsinformationen geprüft** bedeutet, dass die eingereichten Angaben geprüft wurden. Sie bedeutet nicht, dass Kariv die Uhr physisch untersucht, ihr Uhrwerk geprüft oder ihre Echtheit zertifiziert hat. Auch die Freigabe eines Verkäuferkontos ist von der Echtheitsprüfung einer bestimmten Uhr zu unterscheiden.

Eine physische Echtheitsprüfung ist nicht automatisch Bestandteil eines Angebots oder Kaufs. Wird eine bestimmte Uhr als geprüft, authentifiziert oder zertifiziert beschrieben, muss dies durch Unterlagen belegt sein, die die Uhr, die prüfende Person oder Organisation, das Datum und den Prüfumfang nennen. Fordern Sie diese Unterlagen vor dem Kauf beim Verkäufer an. Eine unabhängige Beurteilung ist keine Herstellerfreigabe; Kariv stellt keine Zertifikate im Namen eines Herstellers aus.

Verkäufer müssen Eigentümer der angebotenen Uhren sein und Unterlagen zu Eigentum, Herkunft und ihren Angaben zur Echtheit oder Prüfung aufbewahren. Ein Unternehmen kann eigene Prüfungen durchführen oder einen unabhängigen Fachbetrieb beauftragen; dies darf nicht als Prüfung durch Kariv dargestellt werden. Vom Verkäufer aufbewahrte Nachweise sind nicht automatisch Bestandteil des Kaufs. Im Angebot muss stehen, welche Originalpapiere, Zertifikate oder sonstigen Unterlagen mitgeliefert werden. Relevante Nachweise können vor dem Kauf unter angemessenem Schutz personenbezogener Daten angefragt werden.

## 3. Originalität, Serviceteile und Veränderungen

Eine echte Uhr muss sich nicht mehr vollständig im ursprünglichen Auslieferungszustand befinden. Vintage- und gebrauchte Uhren können Serviceersatzteile, nachträglich gefertigte Komponenten oder spätere Individualisierungen enthalten. Verkäufer müssen bekannte Ersatzteile, Aufarbeitungen, Diamantbesatz und andere Veränderungen klar offenlegen. Nachträgliche Arbeiten dürfen nicht als werkseitig oder vom Hersteller genehmigt dargestellt werden. Die Offenlegung einer Veränderung macht eine gefälschte Uhr oder gefälschte Komponente nicht zulässig.

Box, Papiere, Garantiekarten, Belege und Serviceberichte können die Herkunft stützen, beweisen für sich allein jedoch weder die Echtheit noch die Originalität sämtlicher Komponenten. Aussteller und tatsächlicher Lieferumfang müssen klar sein. Herstellergarantie und Serviceberechtigung richten sich nach den Bedingungen des Herstellers; siehe [Garantierichtlinie](/legal/warranty-policy).

## 4. Vor dem Kauf

Prüfen Sie Beschreibung, Fotos, Zustand, Referenz, Maße, Wartungsverlauf, offengelegte Veränderungen und Lieferumfang gemeinsam. Klären Sie Lücken oder Widersprüche mit dem ausgewiesenen Verkäufer und fordern Sie bei Bedarf weitere Fotos oder Unterlagen an. Eine Angebotsprüfung ersetzt keine Untersuchung der physischen Uhr. Unser [Prüfverfahren](/authentication) erläutert den Unterschied zwischen Angebotsprüfung und dokumentierter Untersuchung.

## 5. Bei Zweifeln

Wenn Sie begründet annehmen, dass eine gelieferte Uhr nicht echt ist oder wesentlich vom Angebot abweicht, dürfen Sie sie nicht tragen, öffnen, kürzen, reparieren oder verändern. Bewahren Sie sämtliche Verpackungen auf und kontaktieren Sie zeitnah [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) mit Bestellnummer, Fotos und Begründung. Wir können eine unabhängige Prüfung verlangen und wenden die einschlägigen Käuferschutz-, Rückgabe- und gesetzlichen Mängelrechte an.

Bewahren Sie Belege und Nachrichten auf. Die [Rückgabe- und Erstattungsrichtlinie](/legal/returns-refund-policy) erklärt das Vorgehen bei Problemen. Eine Käuferschutzfrist verkürzt keine zwingenden Ansprüche gegen den Verkäufer. Dieser Hinweis schließt keine Haftung für Betrug oder Falschdarstellung aus und beschränkt keine zwingenden Verbraucherrechte.`,
});

const BRAND_POLICY = createLegalPage({
  slug: 'brand-disclaimer',
  titleEn: 'Brand Disclaimer',
  titleDe: 'Marken-Haftungsausschluss',
  descriptionEn: 'Trademark, brand affiliation and product-identification information for Kariv Glamour.',
  descriptionDe: 'Informationen zu Marken, Herstellerbeziehungen und Produktkennzeichnung bei Kariv Glamour.',
  contentEn: `## Independent marketplace

Kariv Glamour s.r.o. operates an independent watch marketplace. Each watch is listed and sold by an independent professional dealer approved to use the marketplace. Kariv Glamour is not affiliated with, endorsed by, sponsored by, or an authorised dealer or official service centre of any watch manufacturer displayed on this website.

Each listing identifies the seller for the transaction. Approval to sell on Kariv means approval to use our marketplace; it does not mean authorisation by a watch manufacturer. A seller's own business relationships do not extend to Kariv Glamour. We do not speak or issue certificates on behalf of manufacturers.

## Trademarks and product names

Brand names, logos, model names, reference numbers and other trademarks belong to their respective owners. They are used in listings, navigation and editorial material only as reasonably necessary to identify, describe, compare or discuss genuine products offered by sellers. Their use does not imply a commercial relationship, approval or sponsorship.

## Product imagery and information

The dealer is responsible for the photographs and product information submitted with its listing. Product descriptions and editorial information identify watches and explain their characteristics and history; they are not manufacturer communications. Sellers must have the right to use the material they submit. Rights holders may report a concern about inaccurate attribution or unauthorised content to [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).

## Warranties and service

Any remaining manufacturer warranty or eligibility for manufacturer service is subject to that manufacturer's terms and the documentation for the specific watch. Resale through Kariv does not start, extend or guarantee a manufacturer warranty. Commercial warranties, where explicitly offered, are separate and must identify their provider and terms. Mandatory rights against the contractual seller remain unaffected. See the [Warranty Policy](/legal/warranty-policy) and [Authenticity Disclaimer](/legal/authenticity-disclaimer).`,
  contentDe: `## Unabhängiger Marktplatz

Kariv Glamour s.r.o. betreibt einen unabhängigen Uhrenmarktplatz. Jede Uhr wird von einem unabhängigen gewerblichen Händler angeboten und verkauft, den Kariv für den Marktplatz zugelassen hat. Kariv Glamour ist mit keinem der gezeigten Uhrenhersteller verbunden, wird von keinem dieser Hersteller unterstützt oder gesponsert und ist weder deren autorisierter Händler noch offizielles Servicezentrum.

Jedes Angebot benennt den Verkäufer der Transaktion. Eine Zulassung zum Verkauf auf Kariv ist eine Freigabe für unseren Marktplatz und keine Autorisierung durch einen Uhrenhersteller. Eigene Geschäftsbeziehungen eines Verkäufers erstrecken sich nicht auf Kariv Glamour. Wir sprechen nicht im Namen von Herstellern und stellen keine Zertifikate in deren Namen aus.

## Marken und Produktnamen

Markennamen, Logos, Modellnamen, Referenznummern und sonstige Kennzeichen gehören ihren jeweiligen Inhabern. Sie werden in Angeboten, Navigation und redaktionellen Inhalten ausschließlich insoweit verwendet, wie dies zur Identifikation, Beschreibung, zum Vergleich oder zur Besprechung echter, von Verkäufern angebotener Produkte angemessen erforderlich ist. Die Verwendung bedeutet keine Geschäftsbeziehung, Genehmigung oder Unterstützung.

## Produktbilder und Informationen

Für die mit dem Angebot eingereichten Fotos und Produktinformationen ist der jeweilige Händler verantwortlich. Produktbeschreibungen und redaktionelle Informationen identifizieren Uhren und erläutern ihre Eigenschaften und Geschichte; sie sind keine Mitteilungen des Herstellers. Verkäufer müssen zur Nutzung der eingereichten Inhalte berechtigt sein. Rechteinhaber können Bedenken wegen falscher Zuordnung oder unbefugter Inhalte an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) melden.

## Garantie und Service

Eine verbleibende Herstellergarantie oder Berechtigung zum Herstellerservice richtet sich nach den Herstellerbedingungen und den Unterlagen der konkreten Uhr. Ein Wiederverkauf über Kariv begründet, verlängert oder garantiert keine Herstellergarantie. Gesondert angebotene gewerbliche Garantien müssen Garantiegeber und Bedingungen nennen. Zwingende Rechte gegen den vertraglichen Verkäufer bleiben unberührt. Siehe [Garantierichtlinie](/legal/warranty-policy) und [Echtheitserklärung](/legal/authenticity-disclaimer).`,
});

const IMPRESSUM = createLegalPage({
  slug: 'impressum',
  titleEn: 'Impressum',
  titleDe: 'Impressum',
  descriptionEn: 'Company and contact details for Kariv Glamour s.r.o., the operator of the 24kariv.com watch marketplace.',
  descriptionDe: 'Unternehmens- und Kontaktdaten der Kariv Glamour s.r.o., Betreiberin des Uhrenmarktplatzes 24kariv.com.',
  contentEn: `## Responsible for this website

Kariv Glamour s.r.o. operates this marketplace. The independent dealer identified in each listing is the seller of the watch. The marketplace operator is represented by its Managing Director, Peter Vasko. Legal notices may be sent to the registered office or to [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}).

## Consumer dispute resolution

Please contact us first so we can try to resolve a complaint directly. Consumers may apply to the Czech Trade Inspection Authority (Česká obchodní inspekce), the competent Czech body for alternative dispute resolution: [coi.gov.cz](https://coi.gov.cz/en/alternative-dispute-resolution/).

We are not obliged or committed to participate before another consumer arbitration body unless mandatory law requires it.`,
  contentDe: `## Verantwortlich für diese Website

Kariv Glamour s.r.o. betreibt diesen Marktplatz. Verkäufer der Uhr ist der unabhängige Händler, der im jeweiligen Angebot genannt ist. Die Betreiberin wird durch den Geschäftsführer Peter Vasko vertreten. Rechtliche Mitteilungen können an den eingetragenen Firmensitz oder an [${COMPANY_DETAILS.email}](mailto:${COMPANY_DETAILS.email}) gesendet werden.

## Verbraucherstreitbeilegung

Bitte kontaktieren Sie uns zunächst, damit wir eine Beschwerde unmittelbar zu lösen versuchen können. Verbraucher können sich an die Tschechische Handelsinspektion (Česká obchodní inspekce) als zuständige tschechische Stelle für alternative Streitbeilegung wenden: [coi.gov.cz](https://coi.gov.cz/en/alternative-dispute-resolution/).

Zur Teilnahme an einem Verfahren vor einer anderen Verbraucherschlichtungsstelle sind wir weder verpflichtet noch bereit, sofern zwingendes Recht nichts anderes verlangt.`,
});

// CMS policies can include their revision date as Markdown or as a short HTML paragraph.
export function withoutPolicyUpdateDates(markdown = '') {
  const isDateLine = line => /^(?:last updated(?: on)?|zuletzt aktualisiert(?: am)?|letzte aktualisierung|stand|poslední aktualizace|dernière mise à jour|última actualización)\s*:\s*(?=[^\n]*\d{4})[\d\p{L}., /–-]{4,40}$/iu
    .test(line.replace(/<[^>]*>|[*_#]/g, '').replace(/&nbsp;/gi, ' ').trim());
  return markdown
    .replace(/<(p|div)\b[^>]*>(?:(?!<(?:p|div)\b)[\s\S])*?<\/\1>/gi, block => isDateLine(block) ? '' : block)
    .split(/\r?\n/).filter(line => !isDateLine(line)).join('\n').trim();
}

const LEGAL_PAGE_FALLBACKS = Object.freeze({
  [SHIPPING_POLICY.slug]: SHIPPING_POLICY,
  [RETURNS_POLICY.slug]: RETURNS_POLICY,
  [WARRANTY_POLICY.slug]: WARRANTY_POLICY,
  [TERMS_POLICY.slug]: TERMS_POLICY,
  [PRIVACY_POLICY.slug]: PRIVACY_POLICY,
  [COOKIE_POLICY.slug]: COOKIE_POLICY,
  [AUTHENTICITY_POLICY.slug]: AUTHENTICITY_POLICY,
  [BRAND_POLICY.slug]: BRAND_POLICY,
  [IMPRESSUM.slug]: IMPRESSUM,
});

export function getLegalPageFallback(slug) {
  return Object.hasOwn(LEGAL_PAGE_FALLBACKS, slug) ? LEGAL_PAGE_FALLBACKS[slug] : null;
}

export function getAllLegalPageFallbacks() {
  return Object.values(LEGAL_PAGE_FALLBACKS);
}

export function mergeLegalPageFallbacks(records = []) {
  const remotePages = Array.isArray(records) ? records.filter(Boolean).map(resolveLegalPage) : [];
  const remoteSlugs = new Set(remotePages.map((page) => page.slug));
  return [
    ...remotePages,
    ...getAllLegalPageFallbacks().filter((page) => !remoteSlugs.has(page.slug)),
  ];
}

export function resolveLegalPage(record) {
  const fallback = getLegalPageFallback(record?.slug);
  if (!record || !fallback) return record;
  const resolved = { ...record };
  // The dashboard saves German first in the unlabelled column of legacy rows.
  const sourceLocale = normalizeLocale(record.language);

  for (const field of ['title', 'content', 'seoTitle', 'seoDescription']) {
    for (const locale of ['', ...SUPPORTED_LOCALES]) {
      const key = locale ? `${field}_${locale}` : field;
      const candidates = locale === sourceLocale ? [record[key], record[field]] : [record[key]];
      const published = candidates.find(value => typeof value === 'string' && value.trim() && !supersededLegalField(record.slug, value));
      resolved[key] = published || fallback[key];
    }
  }
  return resolved;
}
