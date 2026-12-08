import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/actions/dealerPurchasePolicies.js', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const input = {
  dealerUserId: 'dealer', policyRevision: 0, sellerVerified: true, paymentDetailsVerified: true,
  directSalesEnabled: true, complianceStatus: 'clear', refundStatus: 'clear',
  paymentBeneficiaryName: 'Example Dealer', paymentBankName: 'Example Bank',
  paymentIban: 'de89 3704 0044 0532 0130 00', paymentBic: '',
};

function fixture({ approved = true, existing = null, concurrent = false, target = 'dealer_commerce_profiles' } = {}) {
  const writes = [];
  const filters = [];
  const deps = {
    'next/cache': { revalidatePath() {} },
    '@/lib/companyDetails': { COMPANY_DETAILS: { legalName: 'Kariv Glamour s.r.o.' } },
    '@/lib/serverAuth': { requireAdmin: async () => ({ id: 'operator' }) },
    '@/lib/supabaseData': { STORE_ID: 'kariv' },
    '@/lib/marketplaceDealers': { loadVerifiedMarketplaceDealers: async () => new Map(approved ? [['dealer', {}]] : []) },
    '@/lib/supabaseAdmin': { supabaseAdmin: { from(table) {
      assert.equal(table, target);
      let writing = false;
      const query = {
        select() { return this; },
        eq(key, value) { if (writing) filters.push([key, value]); return this; },
        update(row) { writing = true; writes.push(row); return this; },
        insert(row) { writing = true; writes.push(row); return this; },
        async maybeSingle() {
          if (!writing) return { data: existing };
          return { data: concurrent ? null : { ...existing, ...writes.at(-1), policy_revision: 1 } };
        },
      };
      return query;
    } } },
  };
  const actions = {};
  compileFunction(outputText, ['require', 'exports'])((name) => {
    assert.ok(deps[name], name);
    return deps[name];
  }, actions);
  return { actions, writes, filters };
}

test('a verified approved dealer can enable direct payment without overwriting any legacy tier settings', async () => {
  const { actions, writes } = fixture();
  const result = await actions.updateDealerPurchasePolicy(input);
  assert.equal(result.ok, true);
  assert.equal(writes[0].payment_iban, 'DE89370400440532013000');
  assert.equal(writes[0].direct_sales_enabled, true);
  assert.equal(writes[0].payment_details_verified_by, 'operator');
  assert.equal(Object.hasOwn(writes[0], 'tier'), false);
  assert.equal(Object.hasOwn(writes[0], 'direct_limit_eur'), false);
});

test('new escrow instructions require the verified Kariv beneficiary, a valid IBAN and the current account revision', async () => {
  const target = 'store_payment_destinations';
  const { actions, writes, filters } = fixture({ target });
  const destination = {
    purchaseRoute: 'escrow', beneficiaryName: 'KARIV Glamour s.r.o.', bankName: 'Test bank',
    verified: true, iban: input.paymentIban, bic: '', updatedAt: '2026-12-07T10:00:00Z',
  };
  for (const override of [{ beneficiaryName: 'Example Dealer' }, { iban: 'DE89370400440532013001' }]) {
    assert.equal((await actions.updatePlatformPaymentDestination({ ...destination, ...override })).ok, false);
  }
  assert.equal(writes.length, 0);
  assert.equal((await actions.updatePlatformPaymentDestination(destination)).ok, true);
  assert.equal(writes[0].verified_by, 'operator');
  assert.deepEqual(filters, [['store_id', 'kariv'], ['purchase_route', 'escrow'], ['updated_at', destination.updatedAt]]);
  const stale = fixture({ target, concurrent: true });
  assert.equal((await stale.actions.updatePlatformPaymentDestination(destination)).ok, false);
});

test('direct-payment release requires independent approval, verification and clear holds', async () => {
  for (const overrides of [{ sellerVerified: false }, { paymentDetailsVerified: false }, { paymentIban: 'invalid' },
    { complianceStatus: 'suspended' }, { refundStatus: 'overdue' }]) {
    const { actions, writes } = fixture();
    assert.equal((await actions.updateDealerPurchasePolicy({ ...input, ...overrides })).ok, false);
    assert.equal(writes.length, 0);
  }
  const { actions, writes } = fixture({ approved: false });
  assert.equal((await actions.updateDealerPurchasePolicy(input)).ok, false);
  assert.equal(writes.length, 0);
});

test('an administrator can disable a revoked dealer and cannot overwrite a concurrent revision', async () => {
  const existing = { dealer_user_id: 'dealer', policy_revision: 4, tier: 'trusted', direct_sales_enabled: true };
  for (const concurrent of [false, true]) {
    const { actions, writes, filters } = fixture({ approved: false, existing, concurrent });
    const result = await actions.updateDealerPurchasePolicy({ ...input, policyRevision: 4, directSalesEnabled: false });
    assert.equal(result.ok, !concurrent);
    assert.equal(writes[0].direct_sales_enabled, false);
    assert.deepEqual(filters, [['store_id', 'kariv'], ['dealer_user_id', 'dealer'], ['policy_revision', 4]]);
    assert.equal(Object.hasOwn(writes[0], 'tier'), false);
  }
  const stale = fixture({ existing });
  assert.equal((await stale.actions.updateDealerPurchasePolicy(input)).ok, false);
  assert.equal(stale.writes.length, 0);
});
