import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const store = '7efd71bc-0287-4f40-8a2f-1de330c49522';
const script = name => fileURLToPath(new URL('../scripts/' + name, import.meta.url));

test('Hostinger preflight and maintenance use the production migration safely during rollout', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'kariv-deploy-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let status = 200;
  let evidenceStatus = 200;
  let reply = [];
  const requests = [];
  const server = createServer(async (req, res) => {
    const body = [];
    for await (const chunk of req) body.push(chunk);
    const path = new URL(req.url, 'http://localhost').pathname;
    requests.push({ path, body: Buffer.concat(body).toString(), key: req.headers.apikey });
    const isRpc = path.includes('/rpc/');
    res.writeHead(isRpc ? status : path.endsWith('/kariv_escrow_evidence') ? evidenceStatus : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(isRpc ? reply : []));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const config = {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:' + server.address().port,
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    NEXT_PUBLIC_STORE_ID: store,
  };
  const env = { ...process.env, NODE_ENV: 'production' };
  for (const key of [...Object.keys(config), '__NEXT_PROCESSED_ENV']) delete env[key];
  await writeFile(join(directory, '.env.production.local'), Object.entries(config).map(pair => pair.join('=')).join('\n'));
  const preflight = (args = ['--check'], extra = {}) =>
    run(process.execPath, [script('check-checkout-migration.mjs'), ...args], { cwd: directory, env: { ...env, ...extra } });
  const maintenance = () => run(process.execPath, [script('releaseEscrowFunds.mjs')], { cwd: directory, env: { ...env, ...config } });

  // Ordinary local builds skip the check, even if an inaccessible database is configured.
  await preflight([]);
  assert.equal(requests.length, 0);
  assert.match((await preflight()).stdout, /No dealers are ready for Kariv escrow checkout/);
  assert.deepEqual(requests[0], { path: '/rest/v1/rpc/kariv_escrow_checkout_ready_dealers', body: JSON.stringify({ p_store_id: store }), key: config.SUPABASE_SERVICE_ROLE_KEY });
  reply = [{ dealer_user_id: 'dealer-1' }];
  assert.match((await preflight()).stdout, /At least one dealer is ready/);
  evidenceStatus = 404;
  await assert.rejects(preflight(), { stderr: /20261208110000_kariv_protected_review.sql/ });
  evidenceStatus = 200;
  await assert.rejects(preflight(['--check'], { NEXT_PUBLIC_STORE_ID: 'wrong-tenant' }), { stderr: /Kariv store ID/ });
  status = 404; reply = { code: 'PGRST202', message: 'Could not find the function public.kariv_escrow_checkout_ready_dealers' };
  await assert.rejects(preflight(), { stderr: /Apply 20261208090000_kariv_guest_escrow_checkout.sql/ });
  status = 401; reply = { code: '42501', message: 'permission denied' };
  await assert.rejects(preflight(), { stderr: /HTTP 401/ });

  const countExistingQueries = () => requests.filter(r => r.path === '/rest/v1/orders').length;
  status = 404; reply = { code: 'PGRST202', message: 'Could not find the function public.expire_kariv_unaccepted_orders(p_store_id) in the schema cache' };
  const missing = await maintenance();
  assert.match(missing.stderr, /Continuing escrow maintenance/);
  assert.match(missing.stdout, /protectedPayoutsDue=/);
  assert.equal(countExistingQueries(), 2);
  status = 200; reply = 1;
  assert.match((await maintenance()).stdout, /expiredUnacceptedOrders=1/);
  assert.equal(countExistingQueries(), 4);
  status = 403; reply = { code: '42501', message: 'permission denied' };
  await assert.rejects(maintenance(), { stderr: /permission denied/ });
  assert.equal(countExistingQueries(), 4);
});
