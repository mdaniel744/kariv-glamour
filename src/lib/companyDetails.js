export const COMPANY_DETAILS = Object.freeze({
  legalName: 'Kariv Glamour s.r.o.',
  registeredAddress: 'Sokolovská 428/130, Karlín, CZ-18600 Praha, Czech Republic',
  companyId: '03964761',
  euid: 'CZVROR.03964761',
  vatId: 'CZ03964761',
  email: 'info@24kariv.com',
  manager: 'Peter Vasko',
});

export function getSupportPhone(value = process.env.NEXT_PUBLIC_SUPPORT_PHONE) {
  const label = typeof value === 'string' ? value.trim() : '';
  const number = label.replace(/[ -]/g, '');
  return /^\+[1-9]\d{6,14}$/.test(number) ? { label, href: 'tel:' + number } : null;
}

const COMPANY_DETAILS_COPY = Object.freeze({
  cs: {
    eyebrow: 'Provozovatel tržiště',
    heading: 'Údaje o společnosti',
    location: 'Praha, Česká republika',
    legalName: 'Obchodní firma',
    registeredAddress: 'Sídlo společnosti',
    companyId: 'IČO',
    euid: 'EUID',
    vatId: 'DIČ',
    manager: 'Jednatel',
    email: 'E-mail',
    supportPhone: 'Telefon zákaznické podpory',
  },
  en: {
    eyebrow: 'Marketplace operator',
    heading: 'Company details',
    location: 'Prague, Czech Republic',
    legalName: 'Registered company',
    registeredAddress: 'Registered office',
    companyId: 'Company ID (IČO)',
    euid: 'EUID',
    vatId: 'VAT ID',
    manager: 'Managing Director',
    email: 'Email',
    supportPhone: 'Customer support phone',
  },
  de: {
    eyebrow: 'Marktplatzbetreiber',
    heading: 'Unternehmensangaben',
    location: 'Prag, Tschechische Republik',
    legalName: 'Eingetragenes Unternehmen',
    registeredAddress: 'Sitz der Gesellschaft',
    companyId: 'Unternehmens-ID (IČO)',
    euid: 'EUID',
    vatId: 'USt-IdNr.',
    manager: 'Geschäftsführer',
    email: 'E-Mail',
    supportPhone: 'Servicetelefon',
  },
});

export function getCompanyDetailsCopy(locale) {
  return COMPANY_DETAILS_COPY[locale] || COMPANY_DETAILS_COPY.en;
}
