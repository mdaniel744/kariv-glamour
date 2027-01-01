import assert from 'node:assert/strict';
import test from 'node:test';
import { WITHDRAWAL_COPY } from '../src/lib/withdrawalCopy.js';
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { POST } from '../app/api/withdrawal/route.js';

const input = { confirmed: true, name: 'Anna Müller', contract: 'KG-01234567 nur Uhr A', email: 'anna@example.org' };
const request = (data, headers = {}) => POST(new Request('https://24kariv.com/api/withdrawal', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(data),
}));

test('guest and logged-in customers can reach a two-step form from the footer and terms', () => {
  for (const file of ['src/components/layout/Footer.jsx', 'src/page-content/LegalPage.jsx']) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /to="\/legal\/widerruf"/);
    assert.match(source, /Vertrag widerrufen/);
    if (file.endsWith('/Footer.jsx')) {
      assert.match(source, /to="\/legal\/widerruf"[^>]*>\s*\{copy\.withdraw\}/);
      for (const locale of ['de', 'en', 'cs', 'fr', 'es']) {
        assert.match(source, new RegExp(locale + ": \\{ cookies: '[^']+', withdraw: '[^']+'"));
      }
    }
  }
  const form = readFileSync('src/components/legal/WithdrawalForm.jsx', 'utf8');
  assert.match(form, /\{copy\.review\}/);
  assert.match(form, /copy\.confirm/);
  assert.equal(WITHDRAWAL_COPY.de.review, 'Angaben prüfen');
  assert.equal(WITHDRAWAL_COPY.de.confirm, 'Widerruf bestätigen');
  for (const lang of ['de','en','cs','fr','es']) {
    const copy = WITHDRAWAL_COPY[lang];
    assert.ok(copy.title && copy.confirm && copy.description);
    for (const [,key] of form.matchAll(/copy\.(\w+)/g)) assert.ok(copy[key], lang + '.' + key);
    if (lang !== 'de') assert.notEqual(copy.confirm, WITHDRAWAL_COPY.de.confirm);
  }
  assert.match(form, /download=/);
  assert.doesNotMatch(form, /useAuth|signIn|localStorage/);
});

test('requires confirmation, a single mailbox, a safe notice, and same-site submission', async () => {
  for (const change of [{confirmed:false}, {contract:' '}, {name:'https://example.de'}, {email:'a@b.de,foo@x.net'}, {contract:'KG-1\nBcc: x'}]) {
    assert.equal((await request({...input, ...change})).status, 400);
  }
  assert.equal((await request(input, {'sec-fetch-site':'cross-site'})).status, 403);
  assert.equal((await request({...input, contract:'1'.repeat(5000)})).status, 400);
});

test('receipts mirror accepted declarations, preserving time and partial scope without changing orders', async t => {
  const keys = ['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD'];
  const original = keys.map(key => process.env[key]);
  t.after(() => keys.forEach((key, i) => {
    if (original[i] === undefined) delete process.env[key];
    else process.env[key] = original[i];
  }));
  for (const key of keys) process.env[key] = key === 'SMTP_PORT' ? '465' : 'fixture';
  const mails = [];
  let failAt = 0;
  t.mock.method(nodemailer, 'createTransport', () => ({
    async sendMail(message) {
      mails.push(message);
      if (mails.length === failAt) throw new Error('provider unavailable');
      return {accepted:[message.to]};
    },
    close() {},
  }));
  const response = await request(input);
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.emailed, true);
  assert.equal(mails[0].to, 'info@24kariv.com');
  assert.equal(mails[1].to, input.email);
  assert.equal(result.receipt, mails[1].text);
  assert.match(result.receipt, /Eingang am .*\d{2}:\d{2}:\d{2}/);
  for (const key of ['name','email','contract']) assert.ok(result.receipt.includes(input[key]));
  assert.doesNotMatch(result.receipt, /Serviceauftrag/);
  assert.match(response.headers.get('cache-control'), /no-store/);
  failAt = 3;
  assert.equal((await request(input)).status, 502);
  assert.equal(mails.length, 3);
  failAt = 5;
  const partial = await (await request(input)).json();
  assert.equal(partial.ok, true);
  assert.equal(partial.emailed, false);
  assert.ok(partial.receipt);
  await request(input);
  await request(input);
  assert.equal((await request(input)).status, 429);
});
