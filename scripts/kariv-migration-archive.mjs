import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createMigrationReports } from './lib/kariv-migration-inventory.mjs';

export const STORE = '7efd71bc-0287-4f40-8a2f-1de330c49522';
const TABLES = ['products', 'translations', 'brands', 'collections', 'categories', 'guides', 'legal_pages', 'faqs', 'website_strings', 'dealer_applications'];
const OUTPUTS = ['catalog.ndjson', 'historical-urls.json', 'inventory.json', 'product-url-aliases.json', 'url-map.json', 'redirects.csv'];
const REPO = realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const write = (file, value) => writeFileSync(file, value, { flag: 'wx', mode: 0o600, encoding: 'utf8' });
const json = value => JSON.stringify(value, null, 2) + '\n';
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');

export function snapshotSql() {
  const statements = TABLES.map(table => {
    const row = table === 'dealer_applications'
      ? "jsonb_build_object('id', r.id, 'store_id', r.store_id, 'dealer_user_id', r.dealer_user_id, 'company_name', r.company_name, 'status', r.status, 'created_at', r.created_at, 'reviewed_at', r.reviewed_at)"
      : 'to_jsonb(r)';
    const order = table === 'translations' ? 'r.entity_type, r.entity_id, r.field_name, r.locale' : 'r.id';
    return `select jsonb_build_object('table','${table}','row',${row}) from public.${table} r where r.store_id = '${STORE}' order by ${order};`;
  });
  const counts = TABLES.map(t => `'${t}',(select count(*) from public.${t} where store_id='${STORE}')`).join(',');
  return `begin transaction isolation level repeatable read read only;
set local row_security = off;
set local statement_timeout = '120s';
select jsonb_build_object('table','store','row',jsonb_build_object('id',id,'owner_user_id',owner_user_id,'as_of',transaction_timestamp())) from public.stores where id='${STORE}';
${statements.join('\n')}
select jsonb_build_object('table','counts','row',jsonb_build_object(${counts}));
commit;`;
}

export function readCatalog(filename) {
  const data = Object.fromEntries(TABLES.map(table => [table, []]));
  let count;
  for (const line of readFileSync(filename, 'utf8').trim().split(/\r?\n/)) {
    const { table, row } = JSON.parse(line);
    if (table === 'store' && !data.store && row.id === STORE && row.owner_user_id?.trim()) data.store = row;
    else if (table === 'counts' && !count) count = row;
    else if (TABLES.includes(table) && row.store_id === STORE) data[table].push(row);
    else throw Error('Unexpected table, duplicate header or wrong store in snapshot.');
  }
  if (!data.store || TABLES.some(t => count?.[t] !== data[t].length)) throw Error('Incomplete snapshot, wrong store, or row count mismatch.');
  return { data, count };
}

function privateOutput(path) {
  // A public/ directory or accidentally staged dump could disclose private drafts.
  const root = realpathSync(dirname(path));
  const inside = relative(REPO, join(root, basename(path)));
  if (!inside || (!inside.startsWith('..' + sep) && inside !== '..' && !/^[a-z]:/i.test(inside))) {
    throw Error('Choose a new directory outside the repository on private storage.');
  }
}

function historicalInputs(options) {
  const known = [];
  for (const [file, staging] of [[options.crawl, false], [options['staging-crawl'], true]]) {
    if (!file) continue;
    const report = JSON.parse(readFileSync(file, 'utf8'));
    if (report.canonicalOrigin !== 'https://24kariv.com' || !report.summary?.sitemapListed || report.summary.sitemapReadComplete !== true) {
      throw Error('Incomplete or wrong-store sitemap crawl.');
    }
    if (staging && (report.sitemapVerification?.checked !== report.summary.sitemapListed || report.sitemapVerification?.failures?.length !== 0)) {
      throw Error('Staging sitemap canonical/response verification must pass before using it for a URL map.');
    }
    const sitemapPaths = new Set(report.sitemapUndiscoveredPaths);
    for (const row of [...report.pages, ...report.unfetchedDiscoveries]) {
      if (row.inSitemap) sitemapPaths.add(row.path);
      if (!staging) known.push({ url: row.path, evidence: 'crawl' });
    }
    if (sitemapPaths.size !== report.summary.sitemapListed) throw Error('Cannot reconcile legacy sitemap crawl.');
    for (const url of sitemapPaths) known.push({ url, evidence: staging ? 'verified_destination' : 'sitemap' });
  }
  if (options.history) {
    const rows = JSON.parse(readFileSync(options.history, 'utf8'));
    if (!Array.isArray(rows)) throw Error('History must be an array of paths or {url, productId} records.');
    for (const row of rows) known.push(typeof row === 'string' ? { url: row, evidence: 'history' } : { url: row.url, productId: row.productId, target: row.target, evidence: 'history' });
  }
  return known;
}

export function verify(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  if (manifest.version !== 1 || manifest.storeId !== STORE || Object.keys(manifest.files).length !== OUTPUTS.length) throw Error('Wrong archive format or store.');
  for (const filename of OUTPUTS) {
    if (digest(join(dir, filename)) !== manifest.files[filename]) throw Error('Checksum mismatch for ' + filename);
  }
  const snapshot = readCatalog(join(dir, 'catalog.ndjson'));
  if (TABLES.some(t => manifest.counts[t] !== snapshot.count[t])) throw Error('Manifest count mismatch.');
  return snapshot;
}

function run() {
  const { values, positionals: [command, path, id, sampleFile, ...unexpected] } = parseArgs({
    allowPositionals: true, options: { crawl: {type:'string'}, 'staging-crawl': {type:'string'}, history: {type:'string'} },
  });
  if (!path || unexpected.length || !['export', 'verify', 'sample'].includes(command) || (command === 'sample' ? !id || !sampleFile : id)) {
    throw Error('Usage: node scripts/kariv-migration-archive.mjs export DIRECTORY [--crawl LEGACY.json] [--staging-crawl STAGING.json] [--history HISTORY.json] | verify DIRECTORY | sample DIRECTORY PRODUCT_UUID NEW_FILE');
  }
  const dir = resolve(path);
  if (command !== 'export') {
    const { data, count } = verify(dir);
    if (command === 'sample') {
      const product = data.products.find(p => p.id === id);
      if (!product) throw Error('Product UUID missing from archive.');
      privateOutput(resolve(sampleFile));
      const translations = data.translations.filter(r => r.entity_type === 'product' && r.entity_id === id);
      write(sampleFile, json({ storeId: STORE, product, translations, brand: data.brands.find(r => r.id === product.brand_id),
        collection: data.collections.find(r => r.id === product.collection_id) }));
    }
    console.log('Verified archive ' + data.store.as_of, count);
    return;
  }
  privateOutput(dir);
  if (existsSync(dir)) throw Error('Choose a fresh output directory.');
  const historical = historicalInputs(values);
  mkdirSync(dir, { mode: 0o700 });
  const snapshotPath = join(dir, 'catalog.ndjson');
  const out = openSync(snapshotPath, 'wx', 0o600);
  try {
    const psql = spawnSync('psql', ['-X', '-w', '-qAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
      input: snapshotSql(), stdio: ['pipe', out, 'pipe'], encoding: 'utf8',
      env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
    });
    if (psql.error) throw psql.error;
    if (psql.status !== 0) throw Error(psql.stderr.trim() || 'psql failed.');
  } finally { closeSync(out); }
  const { data, count } = readCatalog(snapshotPath);
  const reports = createMigrationReports(data, historical);
  write(join(dir, 'historical-urls.json'), json(historical));
  write(join(dir, 'inventory.json'), json(reports.inventory));
  write(join(dir, 'url-map.json'), json(reports.urlMap));
  write(join(dir, 'product-url-aliases.json'), json(reports.aliases));
  write(join(dir, 'redirects.csv'), reports.redirects);
  const files = Object.fromEntries(OUTPUTS.map(f => [f, digest(join(dir, f))]));
  const manifest = { version: 1, asOf: data.store.as_of, storeId: STORE, counts: count, files, includesLegacyCrawl: Boolean(values.crawl) };
  // An interrupted export has no manifest and cannot pass verification.
  write(join(dir, 'manifest.json'), json(manifest));
  verify(dir);
  console.log('Verified Kariv archive', { asOf: manifest.asOf, counts: count, inventory: reports.inventory.counts });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { run(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
