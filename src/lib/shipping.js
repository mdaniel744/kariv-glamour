// Delivery destinations and transit windows are independent of the market
// advertised in the German Merchant Center feed.
export const SHIPPING_COUNTRIES = Object.freeze([
  'DE', 'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE',
]);
export const SHIPPING_TIME_ZONE = 'Europe/Berlin';
export const SHIPPING_CUTOFF_HOUR = 14;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONDAY_TO_SATURDAY = Object.freeze(DAY_NAMES.slice(1));

function countryKey(value) {
  return typeof value === 'string'
    ? value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    : '';
}

// Existing billing profiles stored country names as free text.
const countryCodes = new Map(SHIPPING_COUNTRIES.map(code => [countryKey(code), code]));
for (const locale of ['de', 'en', 'cs']) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  for (const code of SHIPPING_COUNTRIES) countryCodes.set(countryKey(names.of(code)), code);
}
countryCodes.set('czech republic', 'CZ');
countryCodes.set('ceska republika', 'CZ');
countryCodes.set('tschechische republik', 'CZ');

export function getShippingCountryCode(value) {
  return countryCodes.get(countryKey(value)) || null;
}

export function getShippingAddressError(address) {
  const country = getShippingCountryCode(address?.country);
  if (!country) return 'unsupportedCountry';
  if (['fullName', 'street', 'city', 'postalCode'].some(
    key => typeof address[key] !== 'string' || !address[key].trim(),
  )) return 'incomplete';
  if (country === 'DE' && !/^(?!00)\d{5}$/.test(address.postalCode.trim())) return 'invalidGermanPostalCode';
  return null;
}

const berlinClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: SHIPPING_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23',
});

// Gregorian Easter (Meeus/Jones/Butcher), used for the four movable national
// closures. All calculations below use midnight UTC as a civil-date value.
function easterSunday(year) {
  const lunarCycle = year % 19;
  const century = Math.floor(year / 100);
  const shortYear = year % 100;
  const lunarCorrection = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3);
  const epact = (19 * lunarCycle + century - Math.floor(century / 4) - lunarCorrection + 15) % 30;
  const weekday = (32 + 2 * (century % 4) + 2 * Math.floor(shortYear / 4) - epact - (shortYear % 4)) % 7;
  const correction = Math.floor((lunarCycle + 11 * epact + 22 * weekday) / 451);
  const monthAndDay = epact + weekday - 7 * correction + 114;
  return Date.UTC(year, Math.floor(monthAndDay / 31) - 1, (monthAndDay % 31) + 1);
}

const holidaysByYear = new Map();
function isGermanServiceDay(date, serviceDays) {
  if (!serviceDays.includes(DAY_NAMES[date.getUTCDay()])) return false;
  const year = date.getUTCFullYear();
  if (!holidaysByYear.has(year)) {
    // Nationwide closures. Google lists the Easter holidays, Labour Day,
    // German Unity Day and both Christmas days in Merchant Center Help
    // (answer/14949917). New Year's Day also closes nationwide in Germany.
    const easter = easterSunday(year);
    holidaysByYear.set(year, new Set([
      Date.UTC(year, 0, 1), Date.UTC(year, 4, 1), Date.UTC(year, 9, 3),
      Date.UTC(year, 11, 25), Date.UTC(year, 11, 26),
      ...[-2, 1, 39, 50].map(offset => easter + offset * 86400000),
    ]));
  }
  return !holidaysByYear.get(year).has(date.getTime());
}

function addWorkingDays(start, days, serviceDays) {
  const date = new Date(start);
  for (let remaining = days; remaining > 0;) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isGermanServiceDay(date, serviceDays)) remaining--;
  }
  return date;
}

export function getShippingTerms(destination) {
  const countryCode = getShippingCountryCode(destination);
  if (!countryCode) return null;
  if (countryCode !== 'DE') return { countryCode, shippingCost: 0, transitMinDays: 2, transitMaxDays: 7 };
  return {
    countryCode, shippingCost: 0, handlingMinDays: 1, handlingMaxDays: 3,
    transitMinDays: 1, transitMaxDays: 3,
    handlingDays: MONDAY_TO_SATURDAY, transitDays: MONDAY_TO_SATURDAY,
  };
}

export function getShippingEstimate(destination, orderedAt = new Date()) {
  const terms = getShippingTerms(destination);
  // Only the German service has a confirmed handling calendar and cutoff.
  // Other EU estimates are saved as the stated transit window after dispatch.
  if (!terms?.handlingDays) return terms;
  const clock = Object.fromEntries(berlinClock.formatToParts(orderedAt).map(({ type, value }) => [type, value]));
  const localDay = new Date(Date.UTC(Number(clock.year), Number(clock.month) - 1, Number(clock.day)));
  const countsToday = isGermanServiceDay(localDay, terms.handlingDays) && Number(clock.hour) < SHIPPING_CUTOFF_HOUR;
  const start = countsToday ? localDay : addWorkingDays(localDay, 1, terms.handlingDays);
  const firstDispatch = addWorkingDays(start, terms.handlingMinDays, terms.handlingDays);
  const lastDispatch = addWorkingDays(start, terms.handlingMaxDays, terms.handlingDays);
  return {
    ...terms,
    earliestDeliveryDate: addWorkingDays(firstDispatch, terms.transitMinDays, terms.transitDays).toISOString().slice(0, 10),
    latestDeliveryDate: addWorkingDays(lastDispatch, terms.transitMaxDays, terms.transitDays).toISOString().slice(0, 10),
  };
}

export function formatShippingEstimate(estimate, locale = 'de') {
  const { earliestDeliveryDate, latestDeliveryDate } = estimate || {};
  if (estimate?.countryCode !== 'DE' && !earliestDeliveryDate && !latestDeliveryDate) {
    const { transitMinDays, transitMaxDays } = estimate || {};
    if (!Number.isInteger(transitMinDays) || !Number.isInteger(transitMaxDays) || transitMinDays < 1 || transitMaxDays < transitMinDays) return '';
    const range = `${transitMinDays}–${transitMaxDays}`;
    if (locale === 'en') return `${range} working days after dispatch`;
    if (locale === 'cs') return `${range} pracovních dnů po odeslání`;
    return `${range} Werktage nach Versand`;
  }
  if (![earliestDeliveryDate, latestDeliveryDate].every(value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))) return '';
  const first = new Date(earliestDeliveryDate);
  const last = new Date(latestDeliveryDate);
  if (!(first <= last)) return '';
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return formatter.formatRange(first, last);
}
