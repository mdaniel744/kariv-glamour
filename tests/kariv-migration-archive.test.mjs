import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMigrationReports } from '../scripts/lib/kariv-migration-inventory.mjs';
import { readCatalog, STORE, verify } from '../scripts/kariv-migration-archive.mjs';

const shop = { id: STORE, owner_user_id: 'house' };
const tableNames = ['products', 'translations', 'brands', 'collections', 'categories', 'guides', 'legal_pages', 'faqs', 'website_strings', 'dealer_applications'];
function fixtures() {
  const products = [
    { id: 'live', name: 'Modell Eins', slug: 'shared-slug' }, { id: 'draft', status: 'draft', name: 'Unfertig' },
    { id: 'empty', name: 'Keine Fotos', images: [] }, { id: 'own', name: 'Haus', dealer_id: 'house' },
    { id: 'collision', name: 'Weiteres Modell', slug: 'alias-two' },
  ].map(product => ({
    store_id: STORE, dealer_id: 'independent', name: 'Modell', description: 'Diese Uhr hat ein blaues Zifferblatt und ein Gehäuse aus Edelstahl.',
    status: 'active', stock_quantity: 1, price: 2500, language: 'de', brand_id: 'brand', condition: 'used',
    reference_number: 'A-1', images: ['https://example.com/watch.jpg'], ...product,
  }));
  return { store: shop, products, brands: [{ id: 'brand', name: 'Marke', store_id: STORE }], collections: [],
    dealer_applications: [{dealer_user_id: 'independent', company_name: 'Das Geschäft', status: 'approved', created_at: '2026-10-01T00:00:00Z'}],
    translations: [{ entity_id: 'live', entity_type: 'product', field_name: 'slug', value: 'uhr-eins', locale: 'de' },
      { entity_id: 'live', entity_type: 'product', field_name: 'slug', value: 'old-watch', locale: 'en' }] };
}

test('URL migration follows immutable identities, preserves saved aliases and keeps draft/weak content private', () => {
  const report = createMigrationReports(fixtures(), ['/de/about', '/cz/product/old-watch'].map(url => ({url})), { 'archived-name': 'live' });
  assert.deepEqual(report.inventory.counts.status, {active: 4, draft: 1});
  assert.equal(report.inventory.counts.publicProducts, 2);
  assert.equal(report.aliases['archived-name'], 'live');
  assert.equal(report.aliases['shared-slug'], 'live');
  assert.equal(report.aliases['old-watch'], 'live');
  assert.equal(report.aliases['Unfertig'], undefined);
  assert.equal(report.inventory.products.find(p => p.id === 'draft').disposition, 'dealer_draft_ready_for_review');
  assert.deepEqual(report.urlMap.find(r => r.legacy === '/cz/product/old-watch'), {
    legacy: '/cz/product/old-watch', result: 'redirect', id: 'live', target: '/product/uhr-eins',
  });
  assert.match(report.redirects, /"\/en\/product\/draft",""/);
  assert.equal(report.urlMap.find(r => r.legacy === '/de/about').result, 'review');
  assert.throws(() => createMigrationReports(fixtures(), [{url: 'https://outside.test/product/x'}], {}), /belong/);
  assert.throws(() => createMigrationReports(fixtures(), [{url: '/en/product/x', productId: 'wrong'}], {}), /unknown store product/);
});

test('colliding aliases, ambiguous canonical targets and revoked dealer approvals fail closed', () => {
  let report = createMigrationReports(fixtures(), [{url: '/en/product/old-watch', productId: 'collision'}], {});
  assert.equal(report.aliases['old-watch'], undefined);
  assert.equal(report.urlMap.find(r => r.legacy === '/en/product/old-watch').reason, 'ambiguous_slug');
  report = createMigrationReports(fixtures(), [{url: '/en/product/uhr-eins', productId: 'collision'}], {});
  assert.equal(report.aliases['old-watch'], undefined);
  assert.equal(report.urlMap.find(r => r.legacy === '/en/product/old-watch').reason, 'ambiguous_destination');
  const rows = fixtures();
  rows.dealer_applications.push({...rows.dealer_applications[0], status: 'rejected', created_at: '2026-10-01T00:00:00.000001Z'});
  report = createMigrationReports(rows, [], {});
  assert.equal(report.inventory.counts.publicProducts, 0);
  const collision = fixtures();
  collision.products.find(row=>row.id==='collision').slug = 'uhr-eins';
  report = createMigrationReports(collision, [], {});
  assert.equal(report.inventory.counts.publicProducts, 0);
  assert.equal(report.inventory.products.find(p=>p.id==='live').exclusion, 'ambiguous_canonical');
  assert.equal(report.urlMap.find(r=>r.legacy==='/en/product/old-watch').reason, 'ambiguous_destination');
});

test('acceptance CSV includes verified static equivalents and preserves unresolved pages for editorial review', () => {
  const report = createMigrationReports(fixtures(), [
    {url:'/en/about'}, {url:'/cs/legal/podminky',target:'/legal/agb'},
    {url:'/about',evidence:'verified_destination'}, {url:'/legal/agb',evidence:'verified_destination'},
    {url:'/en/watch-guides/retired'},
  ], {});
  assert.match(report.redirects, /"\/en\/about","\/about"/);
  assert.match(report.redirects, /"\/cs\/legal\/podminky","\/legal\/agb"/);
  assert.equal(report.urlMap.find(r=>r.legacy==='/en/watch-guides/retired').result, 'review');
});

test('snapshot reader verifies SQL counts, store boundary and original translation bytes after serialization', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kariv-archive-'));
  try {
    const path = join(dir, 'catalog.ndjson');
    const row = { id: 'translation', store_id: STORE, locale: 'cs', value: 'Původní\n"popis"', translator: 'human' };
    const counts = Object.fromEntries(tableNames.map(t => [t, Number(t === 'translations')]));
    const save = () => writeFileSync(path, [{table:'store',row:shop},{table:'translations',row},{table:'counts',row:counts}].map(x=>JSON.stringify(x)).join('\n'));
    save();
    assert.deepEqual(readCatalog(path).data.translations[0], row);
    counts.products++;
    save();
    assert.throws(() => readCatalog(path), /count mismatch/);
    row.store_id = 'wrong';
    save();
    assert.throws(() => readCatalog(path), /wrong store/);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});

test('an offline sample restores source fields and manual corrections after verifying every checksum', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kariv-restore-'));
  try {
    const product = {id:'watch',store_id:STORE,images:['https://media.example/watch.jpg'],description:'Original listing'};
    const correction = {store_id:STORE,entity_id:'watch',entity_type:'product',field_name:'description',locale:'cs',value:'Ruční oprava',translator:'human'};
    const counts = Object.fromEntries(tableNames.map(t=>[t,Number(['products','translations'].includes(t))]));
    const records = [{table:'store',row:shop},{table:'products',row:product},{table:'translations',row:correction},{table:'counts',row:counts}];
    const files = {};
    for (const [name,content] of Object.entries({'catalog.ndjson':records.map(r=>JSON.stringify(r)).join('\n'),'historical-urls.json':'[]',
      'inventory.json':'{}','url-map.json':'[]','product-url-aliases.json':'{}','redirects.csv':'legacy,target\n'})) {
      writeFileSync(join(dir,name),content);
      files[name] = createHash('sha256').update(content).digest('hex');
    }
    writeFileSync(join(dir,'manifest.json'),JSON.stringify({version:1,storeId:STORE,files,counts}));
    const cli = fileURLToPath(new URL('../scripts/kariv-migration-archive.mjs',import.meta.url));
    const sample = join(dir,'sample.json');
    const execution = spawnSync(process.execPath,[cli,'sample',dir,product.id,sample],{encoding:'utf8'});
    assert.equal(execution.status,0,execution.stderr);
    assert.deepEqual(JSON.parse(readFileSync(sample,'utf8')),{storeId:STORE,product,translations:[correction]});
    appendFileSync(join(dir,'catalog.ndjson'),' ');
    assert.throws(()=>verify(dir),/Checksum mismatch/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
