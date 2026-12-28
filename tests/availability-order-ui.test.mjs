import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as terms from '../src/lib/checkoutTerms.js';

const read = path => readFileSync(new URL('../src/' + path + '.jsx', import.meta.url), 'utf8');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
function component(path, overrides = {}) {
  const imports = {
    react: React, '@/actions/orders': {}, '@/actions/dealerInvoices': {},
    '@/lib/checkoutTerms': terms,
    '@/lib/constants': { formatPrice: amount => Number(amount).toFixed(2) + ' EUR' },
    '@/hooks/useCheckoutQuoteTime': { useCheckoutQuoteTime: () => Date.parse('2026-12-25T13:00:00Z') },
    ...overrides,
  };
  const { outputText } = ts.transpileModule(read(path), {
    fileName: path + '.jsx', compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  const exports = {};
  compileFunction(outputText, ['exports', 'require'])(exports, key => {
    assert.ok(key in imports, key);
    return imports[key];
  });
  return exports.default;
}

const Invoice = component('components/orders/DealerInvoicePanel');
const Buyer = component('components/orders/AvailabilityRequest');
const Admin = component('components/orders/AdminAvailabilityRequest', { '@/components/orders/DealerInvoicePanel': Invoice });
const request = {
  id: 'test1', orderReference: 'KG-TEST1', dealerName: 'Händler GmbH',
  products: [{ productTitle: 'Testuhr', quantity: 1, price: 1190 }],
  billingDetails: { fullName: 'Testkunde', street: 'Testweg 1', city: 'Berlin', postalCode: '10115', country: 'DE' },
  shippingDetails: { country: 'DE' }, totalAmount: 1190, currency: 'EUR',
  availabilityRequest: true, invoiceIssued: false, escrowStatus: 'pending_review', purchaseStatus: 'awaiting_seller_confirmation',
  sellerPaymentInstructions: 'BANK-SECRET', confirmationReference: 'INTERNAL-REFERENCE',
};

test('an unpaid request shows a price and a withdrawal option, never bank details or staff references', () => {
  for (const availabilityConfirmed of [false, true]) {
    const order = { ...request, availabilityConfirmed };
    const html = render(Buyer, { order });
    assert.match(html, /Händler GmbH/);
    assert.match(html, /1190.00 EUR/);
    assert.match(html, /kein Geld/);
    assert.match(html, /Anfrage zurückziehen/);
    assert.doesNotMatch(html, /BANK-SECRET|INTERNAL-REFERENCE/);
    assert.equal(render(Invoice, { order, buyerView: true }), '');
    const cancelled = render(Buyer, { order: { ...order, escrowStatus: 'cancelled' } });
    assert.match(cancelled, /Anfrage storniert/);
    assert.doesNotMatch(cancelled, /BANK-SECRET|<button/);
  }
});

test('staff may prepare invoices only after dealer confirmation and cannot issue before server readiness', () => {
  const onUpdated = () => {};
  const draft = render(Admin, { order: request, onUpdated });
  assert.match(draft, /Testweg 1/);
  assert.match(draft, /Verfügbarkeit bestätigen/);
  assert.doesNotMatch(draft, /Rechnungsentwurf|BANK-SECRET/);
  const order = { ...request, availabilityConfirmed: true };
  const confirmed = render(Admin, { order, onUpdated });
  assert.match(confirmed, /INTERNAL-REFERENCE/);
  assert.match(confirmed, /Rechnungsentwurf/);
  assert.match(confirmed, /<fieldset disabled/);
  assert.match(confirmed, /Vollmacht/);
  assert.doesNotMatch(confirmed, /BANK-SECRET/);
  const cancelled = render(Admin, { order: { ...order, escrowStatus: 'cancelled' }, onUpdated });
  assert.doesNotMatch(cancelled, /<form|BANK-SECRET|<button/);
});

test('issued invoice shows the seller, buyer and German VAT, with instructions only for an open unpaid reservation', () => {
  const order = { ...request, availabilityRequest: false, invoiceIssued: true, escrowStatus: 'dealer_accepted',
    purchaseStatus: 'awaiting_payment', reservationExpiresAt: '2026-12-25T15:00:00Z',
    invoiceDetails: { number: 'RE-101', issued_at: '2026-12-25T12:00:00Z', seller: 'Händler GmbH',
      tax_id: 'TEST-123', address: 'Testweg 2', delivery: 'Januar' } };
  const invoice = changes => render(Invoice, { order: { ...order, ...changes }, buyerView: true });
  const open = invoice({});
  for (const value of ['RE-101', 'Testweg 1', 'Testweg 2', 'TEST-123', '1000.00 EUR', '190.00 EUR', '1190.00 EUR', 'BANK-SECRET', 'Rechnung drucken']) {
    assert.ok(open.includes(value), value);
  }
  assert.doesNotMatch(open, /INTERNAL-REFERENCE/);
  for (const changes of [
    { reservationExpiresAt: '2026-12-25T12:30:00Z' }, { paymentProofUrl: 'private-proof' },
    { escrowStatus: 'cancelled' }, { purchaseStatus: 'paid' }, { escrowStatus: 'funds_secured' },
  ]) assert.doesNotMatch(invoice(changes), /BANK-SECRET|private-proof/);
});

test('guest, account and staff pages isolate request controls from legacy payment controls', () => {
  for (const page of ['GuestOrder', 'portal/PortalOrderDetail', 'admin/AdminOrderDetail']) {
    const source = read('page-content/' + page);
    assert.match(source, /availabilityRequest && !\w+.invoiceIssued/);
    assert.match(source, /invoiceIssued && <DealerInvoicePanel/);
  }
  const list = read('page-content/admin/AdminOrders');
  assert.match(list, /getAdminOrders\(\{ limit: 51, offset: page \* 50, pendingAvailability \}\)/);
  assert.match(list, /!o.availabilityRequest && expanded/);
  const sale = read('page-content/portal/PortalSales');
  assert.match(sale, /sale.availabilityRequest && !sale.invoiceIssued[\s\S]*?declineOrder\(sale\)[\s\S]*?\) : <>/);
});
