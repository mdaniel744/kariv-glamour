import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SHIPPING_COUNTRIES, formatShippingEstimate, getShippingAddressError,
  getShippingCountryCode, getShippingEstimate, getShippingTerms,
} from '../src/lib/shipping.js';

const address = { fullName: 'Lena Müller', street: 'Königstraße 12', city: 'Dresden', postalCode: '01067', country: 'Deutschland' };

test('only Germany is served, including localised names from saved addresses', () => {
  assert.deepEqual(SHIPPING_COUNTRIES, ['DE']);
  for (const country of [' Deutschland ', 'germany', 'Německo', 'de']) assert.equal(getShippingCountryCode(country), 'DE');
  for (const country of ['AT', 'Österreich', 'FR', 'Czech Republic', 'NL', 'CH', 'United Kingdom', 'US', '', null]) {
    assert.equal(getShippingCountryCode(country), null);
    assert.equal(getShippingAddressError({ ...address, country }), 'unsupportedCountry');
    assert.equal(getShippingEstimate(country), null);
  }
});

test('German addresses preserve leading zeroes and require a complete shipping address', () => {
  assert.equal(getShippingAddressError(address), null);
  for (const postalCode of ['1234', '00000', '1234A']) {
    assert.equal(getShippingAddressError({ ...address, postalCode }), 'invalidGermanPostalCode');
  }
  for (const field of ['fullName', 'street', 'city', 'postalCode']) {
    assert.equal(getShippingAddressError({ ...address, [field]: '  ' }), 'incomplete');
  }
});

test('German delivery is free and historical EU estimates still display on existing orders', () => {
  const monday = new Date('2026-12-07T12:59:59Z');
  const serviceDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  assert.deepEqual(getShippingEstimate('DE', monday), {
    countryCode: 'DE', shippingCost: 0, handlingMinDays: 1, handlingMaxDays: 3,
    transitMinDays: 1, transitMaxDays: 3, handlingDays: serviceDays, transitDays: serviceDays,
    earliestDeliveryDate: '2026-12-09', latestDeliveryDate: '2026-12-14',
  });
  assert.equal(getShippingTerms('AT'), null);
  const historic = { countryCode: 'AT', shippingCost: 0, transitMinDays: 2, transitMaxDays: 7 };
  assert.equal(formatShippingEstimate(historic, 'de'), '2–7 Werktage nach Versand');
});

test('14:00 Berlin advances the calculation in winter and summer; both services run on Saturday and skip Sunday', () => {
  assert.equal(getShippingEstimate('DE', new Date('2026-12-07T13:00:00Z')).earliestDeliveryDate, '2026-12-10');
  assert.equal(getShippingEstimate('DE', new Date('2026-07-06T11:59:59Z')).earliestDeliveryDate, '2026-07-08');
  assert.equal(getShippingEstimate('DE', new Date('2026-07-06T12:00:00Z')).earliestDeliveryDate, '2026-07-09');
  assert.equal(getShippingEstimate('DE', new Date('2026-12-03T10:00:00Z')).earliestDeliveryDate, '2026-12-05');
  assert.equal(getShippingEstimate('DE', new Date('2026-12-04T13:00:00Z')).earliestDeliveryDate, '2026-12-08');
  assert.equal(getShippingEstimate('DE', new Date('2026-12-05T11:00:00Z')).earliestDeliveryDate, '2026-12-08');
  for (const date of ['2026-12-05T13:00:00Z', '2026-12-06T22:30:00Z']) {
    assert.equal(getShippingEstimate('DE', new Date(date)).earliestDeliveryDate, '2026-12-09');
  }
});

test('confirmation formats stored dates and tolerates older orders without an estimate', () => {
  assert.equal(formatShippingEstimate(null), '');
  assert.equal(formatShippingEstimate({ earliestDeliveryDate: 'invalid', latestDeliveryDate: '2026-12-15' }), '');
  assert.match(formatShippingEstimate({ earliestDeliveryDate: '2026-12-09', latestDeliveryDate: '2026-12-15' }, 'de'), /9.*15/);
});

test('German estimates skip nationwide holidays during handling and transit, including across years', () => {
  for (const [orderDate, firstDelivery] of [
    ['2026-04-02', '2026-04-07'], // Good Friday and Easter Monday
    ['2027-03-25', '2027-03-30'], // following year's movable Easter closures
    ['2026-05-13', '2026-05-16'], // Ascension
    ['2026-05-23', '2026-05-27'], // Whit Monday
    ['2026-10-01', '2026-10-05'], // national holiday on a Saturday
    ['2026-12-24', '2026-12-29'], // two Christmas holidays and a Sunday
    ['2026-12-31', '2027-01-04'], // New Year's Day
  ]) {
    assert.equal(getShippingEstimate('DE', new Date(orderDate + 'T10:00:00Z')).earliestDeliveryDate, firstDelivery);
  }
  assert.equal(getShippingEstimate('DE', new Date('2026-05-01T08:00:00Z')).earliestDeliveryDate, '2026-05-05');
});
