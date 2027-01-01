// Fingerprints (normalized length and FNV-1a) of the bundled policies and
// descriptions from revisions 0c7d9d9, 2787272, 999a0e7, c387eaf and face14e. Compare
// whole fields so an older custom CMS policy can still be authoritative.
const LEGACY_FIELDS = {
  'shipping-policy': [
    '3119:3xly9m', '2973:1yzi4n9', // EN and CS before invoice-based orders
    '4000:1hbfs25', // German checkout assumed immediate payment
    '3671:19p23gf', // German shipping before the payment-receipt clarification
    '3425:6fzexn', '4021:1uq8tdo', '3274:5toi75',
    '3202:ll4jl5', '3731:8uiigh', '2982:d5l761', '89:lbi03f', '97:1y2f5ks', '95:eso6og',
    '2864:kiz1zc', '3388:18k4u3t', '2667:1lg2zxi',
    '3275:83xc12', '3820:1i3jo2e', '3062:tuzyzu',
  ],
  'returns-refund-policy': [
    '5943:onkx9l', '5666:1r80pvt', // EN and CS before invoice-based orders
    '7343:1duhho5', // German checkout automatically took payment
    '7030:5umlga', // German returns before the current and historical order distinction
    '6221:1tcslrs', '7334:1d53qi7', '5964:zsobvn',
    '5668:7xacne', '6655:1cilovc', '5393:1ph5dvn',
    '6121:1fusar3', '7085:1i4agvy', '5736:1t5tg2b', '82:79b4f', '83:sgr8h6', '76:4p2pif',
    '3489:1j4tarx', '4011:ufr55e', '3200:1y84y62', '3132:1xywqpf', '3667:ig0ukm', '2893:1kucutl',
  ],
  'warranty-policy': [
    '2939:z3zbh1', '3421:69j5vf', '2720:lnj60t', '99:1k35kf9', '106:5zjr3j', '70:3x6imf',
    '2342:1rf7qu3', '2710:18j4yr1', '2108:17mc56z',
  ],
  'terms-and-conditions': [
    '6846:1f5auml', '6062:1a6jmk5', // EN and CS before invoice-based orders
    '8079:1lvtv38', // German checkout started a 24-hour reservation
    '7665:cqp7mt', // German terms before the reservation deadline disclosure
    '6913:15emxx7', '7735:zw4d7p', '6122:1vonrrx',
    '6649:1rsc2s4', '7461:1ldaje0', '5804:lqfnmb',
    '6671:1ha1822', '7485:1slxc0x', '5891:nq80q3', '83:1ikrfn', '87:1fke4jf', '58:16tlq71',
    '5989:ymxxa2', '6760:jutdfi', '5228:wtnx7t',
  ],
  'privacy-policy': [
    '6372:1myxjep', // German privacy notice before availability requests
    '5535:e8k2pb', '6442:1woe5rz', '4789:14rwp8m',
    '5379:ithord', '6288:1mzokrf', '4595:1j5iffs', '83:13ncfmz', '94:1py5x6r', '60:99k8dt',
  ],
  'authenticity-disclaimer': [
    '4072:1uy765x', '4369:1kxd8yq', '3665:ilrmat', '103:1bgo6cp', '101:17r5o82', '96:1x7jl4u',
    '4040:rab8j8', '4335:1d0ird6', '3630:ckrhoh', '2057:15onff1', '2217:1w4bhv9', '1788:1ju9x6w',
    '79:erjzhn', '80:ag9sdl', '66:p1fd09',
  ],
  'brand-disclaimer': [
    '2036:1hbdfc', '2236:z58rfx', '1856:996z50', '86:1v7bnlb', '90:xz8st2', '64:1npw0wu',
    '1380:up3tcn', '1579:hj0noa', '1247:qdt60o',
  ],
  'impressum': [
    '588:7ji513', '725:1nomtey', '551:1c7k7r', '61:25qdfh', '66:tf1ecv', '68:1m2lp62',
  ],
};

function plainPolicyText(value) {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&(?:quot|#34);/gi, '"')
    .replace(/&(?:apos|#39|rsquo|lsquo);|[’‘]/gi, "'")
    .replace(/[*_#]/g, '')
    .replace(/\s+/g, ' ')
    .trim().toLowerCase();
}

function fingerprint(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return text.length + ':' + (hash >>> 0).toString(36);
}

// Only current, affirmative claims about the marketplace are superseded.
// References to a past purchase still identify the original contractual seller.
const RETAIL_CLAIMS = [
  /\b(?:we sell|kariv(?: glamour)? sells) (?:watches )?from (?:our|its) own (?:stock|inventory)\b/,
  /\b(?:for a kariv-owned watch, kariv arranges|the seller (?:identified for each order )?may be kariv glamour|facilitate(?:s)? listings from private owners)\b/,
  /\bprivate (?:sellers|owners|individuals) (?:can|may) (?:also )?(?:list|sell) (?:their )?watches\b/,
  /\b(?:wir verkaufen|kariv(?: glamour)? verkauft) uhren aus (?:eigenem|unserem) bestand\b/,
  /\b(?:verkäufer kann kariv glamour|uhr aus karivs eigenem bestand veranlasst kariv|ermöglich(?:en|t) angebote von privaten eigentümern)\b/,
  /(?:privatpersonen|private (?:verkäufer|eigentümer)) (?:können|dürfen) (?:ihre )?uhren (?:anbieten|verkaufen|einstellen)/,
  /(?:prodáváme|kariv(?: glamour)? prodává) hodinky z vlastních zásob|prodejcem uvedeným u objednávky může být kariv|za hodinky z vlastních zásob zajišťuje refundaci kariv|zprostředkováv(?:áme|á) nabídky soukromých vlastníků/,
  /soukrom(?:í (?:prodejci|vlastníci)|é osoby) mohou (?:nabízet|prodávat) (?:své )?hodinky/,
];

const RETIRED_PAYOUT_CLAIMS = [
  /(?:funds|payments?|payouts?) (?:are |is )?released only (?:when|after) (?:the buyer|you) confirm/,
  /(?:auszahlung|freigabe) erfolgt (?:erst|nur) (?:nach|wenn).*(?:bestätigung|bestätig)/,
  /(?:výplata|uvolnění (?:platby|prostředků)) (?:proběhne |nastane )?(?:pouze|až) po potvrzení/,
];

const RETIRED_CHECKOUT_COPY = {
  'shipping-policy': [
    /delivery (?:to other eu countries|within the czech republic): shipping is free/,
    /lieferung in andere eu-länder: der versand ist .*kostenlos/,
    /die lieferprognose im checkout setzt einen sofortigen zahlungseingang voraus/,
    /mit ihrer unverbindlichen anfrage beginnt noch keine lieferfrist/,
    /doručení do ostatních zemí eu: doprava je .*zdarma/,
  ],
  'returns-refund-policy': [
    /open an order case from your account and select the return\/refund reason/,
    /auf der bestellseite ihres kontos einen fall und wählen sie/,
    /bei neuen bestellungen über den kariv-checkout (?:nimmt kariv|beginnt die 14-tägige prüffrist)/,
    /na stránce objednávky ve svém účtu a zvolte důvod/,
  ],
  'terms-and-conditions': [
    /insured shipping to the selected available eu destination|versichertem versand in das gewählte verfügbare eu-lieferland|pojištěné dopravy do zvolené dostupné země eu/,
    /eligible transactions may use a protected payment or escrow-style process/,
    /für berechtigte transaktionen kann ein geschützter zahlungs- oder treuhandprozess angeboten werden/,
    /bei einer neuen bestellung über kariv wird die uhr ab bestellung 24 stunden für sie reserviert/,
    /überweisen sie den kaufpreis in euro innerhalb der 24-stündigen reservierung/,
    /im checkout senden sie kariv eine unverbindliche anfrage/,
    /für neue anfragen ist die zahlung derzeit deaktiviert/,
    /způsobilé transakce mohou využívat chráněnou platbu nebo postup obdobný úschově/,
  ],
};

const HISTORICAL = /(?:previous(?:ly)?|historical|earlier (?:order|purchase)|former(?:ly)?|used to|prior to|no longer|früher|damals|ehemalig|nicht mehr|zuvor|dříve|dřívější|původní|v minulosti|již ne)/;

export function supersededLegalField(slug, value) {
  if (typeof value !== 'string' || !LEGACY_FIELDS[slug]) return false;
  const text = plainPolicyText(value);
  if (LEGACY_FIELDS[slug].includes(fingerprint(text))) return true;
  return text.split(/[.!?]\s+/u).some((sentence) => {
    if (HISTORICAL.test(sentence)) return false;
    return RETAIL_CLAIMS.some((claim) => claim.test(sentence))
      || RETIRED_CHECKOUT_COPY[slug]?.some((claim) => claim.test(sentence))
      || (slug === 'returns-refund-policy' && RETIRED_PAYOUT_CLAIMS.some((claim) => claim.test(sentence)));
  });
}
