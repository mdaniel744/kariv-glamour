import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';

const checkout = '/var/www/kariv';
const store = '7efd71bc-0287-4f40-8a2f-1de330c49522';

async function check() {
  // Hostinger builds from this checkout. Local and CI builds can use fixtures.
  const onHostinger = process.platform === 'linux' && existsSync(checkout) && realpathSync(checkout) === process.cwd();
  if (!onHostinger && !process.argv.includes('--check')) return;

  const require = createRequire(import.meta.url);
  const { loadEnvConfig } = createRequire(require.resolve('next/package.json'))('@next/env');
  loadEnvConfig(process.cwd(), false);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || (process.env.NEXT_PUBLIC_STORE_ID || store) !== store) {
    throw new Error('Check the Kariv store ID and server-side Supabase configuration.');
  }

  const response = await fetch(new URL('/rest/v1/rpc/kariv_escrow_checkout_ready_dealers?select=dealer_user_id&limit=1', url), {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_store_id: store }),
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (error.code === 'PGRST202') {
      throw new Error('Apply 20261208090000_kariv_guest_escrow_checkout.sql to the Kariv Supabase project, then retry.');
    }
    throw new Error('Could not verify dealer checkout in Supabase (HTTP ' + response.status + ').');
  }
  const dealers = await response.json();
  if (!Array.isArray(dealers) || dealers.some(row => !row?.dealer_user_id)) {
    throw new Error('Supabase returned an unexpected dealer-readiness response.');
  }
  const evidence = await fetch(new URL('/rest/v1/kariv_escrow_evidence?select=order_id&limit=0', url), {
    headers: { apikey: key, Authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (!evidence.ok || !Array.isArray(await evidence.json())) {
    throw new Error('Verify the Kariv escrow review migration (20261208110000_kariv_protected_review.sql) and the server connection before deployment.');
  }
  console.log(dealers.length
    ? 'Kariv checkout migration verified. At least one dealer is ready.'
    : 'Kariv checkout migration verified. No dealers are ready for Kariv escrow checkout yet. Verify the Kariv escrow bank account and approved dealer assignments.');
}

check().catch(error => {
  console.error('Kariv checkout build preflight: ' + error.message);
  process.exitCode = 1;
});
