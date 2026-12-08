import test from 'node:test';
import assert from 'node:assert/strict';
import { getCheckoutQuote } from '../src/lib/checkoutTerms.js';
import { getEscrowCopy } from '../src/lib/escrowCopy.js';

test('net, included German VAT and free shipping reconcile to the advertised cent', () => {
  for (const [gross, net, vat] of [[3750, 3151.26, 598.74], [1950.50, 1639.08, 311.42], [0.03, 0.03, 0], [0.04, 0.03, 0.01]]) {
    const quote = getCheckoutQuote({ amount: gross, currency: 'EUR', country: 'DE' });
    assert.equal(quote.netAmount, net);
    assert.equal(quote.vatAmount, vat);
    assert.equal(quote.shippingCost, 0);
    assert.equal(quote.protectionFee, 0);
    assert.equal(quote.total, gross);
    assert.equal(Math.round(net * 100) + Math.round(vat * 100), Math.round(gross * 100));
  }
});

test('a missing price or unserved destination never produces a checkout total', () => {
  assert.equal(getCheckoutQuote({ amount: null, currency: 'EUR', country: 'DE' }).total, null);
  assert.equal(getCheckoutQuote({ amount: Infinity, currency: 'EUR', country: 'DE' }).total, null);
  assert.equal(getCheckoutQuote({ amount: 102, country: 'DE' }).total, null);
  for (const country of ['', 'not-a-country', 'CH', 'AT', 'FR']) {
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
