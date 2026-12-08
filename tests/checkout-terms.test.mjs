import test from 'node:test';
import assert from 'node:assert/strict';
import { getCheckoutQuote } from '../src/lib/checkoutTerms.js';
import { getEscrowCopy } from '../src/lib/escrowCopy.js';

test('a gross watch price is the protected checkout total for every supported destination', () => {
  for (const [country, days] of [['DE', [1, 3]], ['FR', [2, 7]]]) {
    const quote = getCheckoutQuote({ amount: 1950.50, currency: 'EUR', country });
    assert.equal(quote.subtotal, 1950.50);
    assert.equal(quote.shippingCost, 0);
    assert.equal(quote.protectionFee, 0);
    assert.equal(quote.additionalTax, 0);
    assert.equal(quote.total, 1950.50);
    assert.deepEqual([quote.shipping.transitMinDays, quote.shipping.transitMaxDays], days);
  }
});

test('a missing price or unserved destination never produces a checkout total', () => {
  assert.equal(getCheckoutQuote({ amount: null, currency: 'EUR', country: 'DE' }).total, null);
  assert.equal(getCheckoutQuote({ amount: Infinity, currency: 'EUR', country: 'DE' }).total, null);
  assert.equal(getCheckoutQuote({ amount: 102, country: 'DE' }).total, null);
  for (const country of ['', 'not-a-country', 'CH']) {
    const quote = getCheckoutQuote({ amount: 102, currency: 'EUR', country });
    assert.equal(quote.shippingCost, null);
    assert.equal(quote.total, null);
  }
});

test('legacy non-EUR listings preserve the recorded amount without producing a payable total', () => {
  for (const currency of ['USD', 'CZK', 'CHF']) {
    const quote = getCheckoutQuote({ amount: 450, currency, country: 'DE' });
    assert.equal(quote.subtotal, 450);
    assert.equal(quote.currency, currency);
    assert.equal(quote.total, null);
  }
});

test('new-order messaging distinguishes immediate transfer and voluntary early release from legacy terms', () => {
  for (const locale of ['en', 'de', 'cs']) {
    const current = getEscrowCopy(locale, true);
    const previous = getEscrowCopy(locale);
    assert.match(current.descriptions.dealer_accepted, /Kariv Glamour s\.r\.o\./);
    assert.notEqual(current.labels.dealer_accepted, previous.labels.dealer_accepted);
    assert.notEqual(current.descriptions.verified, previous.descriptions.verified);
    assert.notEqual(current.descriptions.funds_released, previous.descriptions.funds_released);
    assert.match(current.protectionDescription, /14/);
  }
});
