// Run with a local PGlite module path, or install @electric-sql/pglite for
// this optional integration check. The database is created entirely in memory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { snapshotSql, STORE } from '../scripts/kariv-migration-archive.mjs';

const { PGlite } = await import(process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : '@electric-sql/pglite');
const db = new PGlite();
const up = readFileSync(new URL('../supabase/migrations/20261204090000_protect_kariv_drafts.sql', import.meta.url), 'utf8');
const down = readFileSync(new URL('../scripts/rollback-kariv-draft-policies.sql', import.meta.url), 'utf8');
const other = '00000000-0000-0000-0000-000000000002';
const uuid = n => '10000000-0000-0000-0000-' + String(n).padStart(12,'0');
const values = rows => rows.map(row => '(' + row.map(v => v == null ? 'null' : "'" + String(v).replaceAll("'", "''") + "'").join(',') + ')').join(',');
const products = [
  [1,STORE,'active','verified',null], [2,STORE,'draft','verified',null], [3,STORE,'active',null,null],
  [4,STORE,'active','house',null], [5,STORE,'active','revoked',null], [6,STORE,'active','disputed',null],
  [7,STORE,'active','other-tenant-only',null], [8,STORE,'active','verified','other-user'],
  [9,other,'draft',null,null], [10,STORE,'active',null,'verified'], [11,STORE,'active','noname',null],
  [12,STORE,'active','tie',null], [13,STORE,'active','badtime',null], [14,STORE,'active',' verified',null],
  [15,STORE,'active',' ', 'verified'], [16,STORE,'active','verified','verified'],
].map(([n,...rest]) => [uuid(n),...rest]);
const applications = [
  ['verified','approved','Horloger','2026-01-01'], ['house','approved','Maison','2026-01-01'],
  ['revoked','approved','Former','2026-01-01'], ['revoked','rejected','Former','2026-01-02'],
  ['disputed','approved','A','2026-01-01'], ['disputed','approved','B','2026-01-01'],
  ['noname','approved','  ','2026-01-01'], ['tie','approved','A','2026-01-01'], ['tie','pending','A','2026-01-01'],
  ['badtime','approved','A','2026-01-01'], ['badtime','approved','A',null],
  ['other-tenant-only','approved','A','2026-01-01'],
].map(([id,...rest], index) => [uuid(100 + index),id === 'other-tenant-only' ? other : STORE,id,...rest,null]);
const translations = products.flatMap(([id,store]) => ['en','de','cs'].map(locale => [store,'product',id,'description',locale,locale]));
translations.push([STORE,'product','invalid-legacy-id','name','de','retired'], [STORE,'brand','brand-legacy-id','name','cs','CMS']);

try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table stores(id uuid primary key, owner_user_id text);
    create table products(id uuid primary key, store_id uuid, status text, dealer_id text, dealer_user_id text);
    create table translations(store_id uuid, entity_type text, entity_id text, field_name text, locale text, value text);
    create table dealer_applications(id uuid,store_id uuid,dealer_user_id text,status text,company_name text,created_at timestamptz,reviewed_at timestamptz);
    insert into stores values ('${STORE}','house'),('${other}','another-owner');
    insert into products values ${values(products)};
    insert into translations values ${values(translations)};
    insert into dealer_applications values ${values(applications)};
    grant select on products,translations to anon, authenticated, service_role;
    create policy old_public on products for select using(true);
    create policy old_public on translations for select using(true);
    ${['brands','collections','categories','guides','legal_pages','faqs','website_strings'].map(t=>'create table '+t+'(id uuid,store_id uuid);').join('')}
  `);
  await assert.rejects(() => db.exec(up), /Enable and test platform RLS/);
  await db.exec('rollback; alter table products enable row level security; alter table translations enable row level security;');
  const exportRows = (await db.exec(snapshotSql())).flatMap(r => r.rows.map(v => v.jsonb_build_object));
  const count = exportRows.find(entry => entry.table === 'counts').row;
  assert.equal(count.products, products.length - 1);
  assert.equal(count.translations, translations.length - 3);
  assert.equal(exportRows.filter(entry => entry.table === 'products').length, count.products);
  await db.exec(up);
  const visible = async () => (await db.query('select id from products order by id')).rows.map(v => v.id);
  for (const role of ['anon','authenticated']) {
    await db.exec('set role ' + role);
    assert.deepEqual(await visible(), [1,9,10,15,16].map(uuid));
    const tr = (await db.query('select store_id,entity_type,entity_id,locale from translations')).rows;
    assert.deepEqual(tr.filter(r=>r.store_id===STORE && r.entity_type==='product').map(r=>[r.entity_id,r.locale]).sort(),
      [1,10,15,16].map(n=>[uuid(n),'de']));
    assert.equal(tr.filter(r=>r.store_id===other).length, 3);
    assert.equal(tr.filter(r=>r.entity_type==='brand').length, 1);
    await assert.rejects(() => db.query('select * from kariv_publication_private.verified_dealers()'), /permission denied/);
    await assert.rejects(() => db.query('select * from dealer_applications'), /permission denied/);
    await db.exec('reset role');
  }
  await db.exec('set role service_role');
  assert.equal((await visible()).length, products.length);
  assert.equal((await db.query('select * from translations')).rows.length, translations.length);
  await db.exec("reset role; update stores set owner_user_id = null where id = '" + STORE + "'; set role anon");
  assert.deepEqual(await visible(), [uuid(9)]);
  await db.exec("reset role; update stores set owner_user_id = 'house' where id = '" + STORE + "'");
  await db.exec(down);
  await db.exec('set role anon');
  assert.equal((await visible()).length, products.length);
  // Historical databases may lack the alternative assignment column.
  await db.exec('reset role; alter table products drop column dealer_user_id');
  await db.exec(up);
  await db.exec('set role anon');
  assert.deepEqual(await visible(), [1,8,9,16].map(uuid));
  console.log('Passed PostgreSQL access, multilingual archive, legacy-schema and rollback checks.');
} finally { await db.close(); }
