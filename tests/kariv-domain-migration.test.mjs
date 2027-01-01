import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrationLocation, resolveLegacyDestination } from '../src/lib/legacyStorefront.js';
import { localizedHref } from '../src/lib/localizedHref.js';
import { splitStorefrontPath } from '../src/lib/publicRoutes.js';

const nginx = readFileSync(new URL('../deploy/nginx/karivglamour-redirect.conf', import.meta.url), 'utf8');
const host = 'https://24kariv.com';
const matcher = new RegExp(nginx.match(/^\s*~\*(\S+) \$request_uri;/m)[1], 'i');
const data = {
  getProductBySlug: async slug => slug === 'retired' ? null :
    { isPublished: slug !== 'draft', slug_de: 'omega-123' },
};

async function destination(path) {
  const url = new URL(matcher.test(path) ? path : '/de' + path, host);
  const parts = splitStorefrontPath(url.pathname);
  assert.ok(parts.legacy || ['en', 'cs'].includes(parts.locale));
  const result = await resolveLegacyDestination(parts.path, data);
  return result && migrationLocation(localizedHref(result, parts.locale), url.searchParams, host);
}

test('the legacy vhost has fixed destinations, TLS for both hosts, and protected service paths', () => {
  assert.match(nginx, /server_name karivglamour\.com www\.karivglamour\.com;/);
  assert.match(nginx, /listen 80;/);
  assert.match(nginx, /listen 443 ssl;/);
  assert.match(nginx, /location = \/deploy-hook \{[\s\S]+?proxy_pass http:\/\/127\.0\.0\.1:9003;/);
  assert.match(nginx, /__clerk\|sso-callback/);
  assert.match(nginx, /api\/internal\/dealer-role-sync\$/);
  assert.doesNotMatch(nginx, /return 30\d https?:\/\/\$host/);
  assert.match(nginx, /proxy_redirect ~\^\(\/\.\*\)\$ https:\/\/24kariv\.com\$1;/);
  assert.match(nginx, /default \/de\$request_uri;/);
  const page = nginx.slice(nginx.indexOf('    location / {'));
  assert.match(page, /request_method !~ \^\(\?:GET\|HEAD\)\$/);
  assert.match(page, /proxy_pass_request_headers off;/);
  assert.match(page, /proxy_pass_request_body off;/);
  const privatePaths = new RegExp(nginx.match(/location ~\* (\S+portal\S+) \{/)[1], 'i');
  for (const path of ['/en/checkout/1', '/guest-order/receipt', '/cs/admin', '/de/portal', '/api/contact']) {
    assert.ok(privatePaths.test(path), path);
  }
});

test('old-domain paths preserve page identity, canonical slugs and repeated parameters', async () => {
  for (const prefix of ['', '/en', '/de', '/cs', '/cz']) {
    const base = host + ({ '/cs': '/cs', '/cz': '/cs', '/en': '/en' }[prefix] || '');
    assert.equal(await destination(prefix + '/shop?a=1&a=2'), base + '/shop?a=1&a=2');
    assert.equal(await destination(prefix + '/brands/rolex'), base + '/brands/rolex');
    assert.equal(await destination(prefix + '/contact'), base + '/customer-service');
    assert.equal(await destination(prefix + '/product/omega-old'), base + '/product/omega-123');
    assert.equal(await destination(prefix + '/product/retired'), null);
    assert.equal(await destination(prefix + '/product/draft'), null);
    assert.equal(await destination(prefix + '/bad-old-path'), null);
  }
  assert.equal(await destination('/en/mens-watches?gender=other&a=1'), host + '/en/shop?gender=Men&a=1');
  assert.equal(await destination('/de/gebrauchte-rolex-uhren'), host + '/rolex-gebraucht-kaufen');
  assert.equal(await destination('/cs/watch-guides/service-history'),
    host + '/cs/guides/how-to-safely-buy-a-pre-owned-luxury-watch#condition-service');
});

test('installer refuses unsafe vhost layouts and rolls back only its own file', t => {
  const path = fileURLToPath(new URL('../scripts/kariv-domain-migration.py', import.meta.url));
  const result = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', String.raw`
import importlib.util, pathlib, sys, tempfile
spec=importlib.util.spec_from_file_location('migration',sys.argv[1])
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
base='include /etc/nginx/conf.d/*.conf; server_name 24kariv.com; '
base+=''.join('listen '+addr+' default_server; ' for addr in ['80','443','[::]:80','[::]:443'])
m.check_layout(base)
def must_fail(fn):
    try: fn()
    except RuntimeError: return
    raise AssertionError('Expected safe refusal')
for config in [base+'server_name karivglamour.com;',base+'server_name www.karivglamour.com;',
               base.replace('default_server',''),base.replace('24kariv.com','example.org')]:
    must_fail(lambda:m.check_layout(config))
with tempfile.TemporaryDirectory(dir=pathlib.Path(sys.argv[1]).parent) as directory:
    m.TARGET=pathlib.Path(directory)/'temp.conf'
    m.run=lambda *args: base
    m.check_certificate=lambda: m.require(False,'missing certificate')
    must_fail(m.install)
    assert not m.TARGET.exists()
    # Windows managed workspaces prohibit hard links. Exercise the exclusive
    # create contract there, and use the actual hard link on the target Linux OS.
    if sys.platform == 'win32':
        def publish(src,dst):
            with dst.open('xb') as out: out.write(src.read_bytes())
        m.os.link=publish
    m.preflight=lambda:None
    reloads=[]
    m.reload_nginx=lambda: reloads.append(m.TARGET.exists())
    m.smoke=lambda: m.require(False,'failed live probe')
    must_fail(m.install)
    assert not m.TARGET.exists() and reloads==[True,False]
    m.smoke=lambda:None
    m.install()
    assert m.TARGET.read_bytes()==m.SOURCE.read_bytes()
    m.TARGET.write_text('operator managed')
    must_fail(m.rollback)
    assert m.TARGET.read_text()=='operator managed'
`, path], { encoding: 'utf8' });
  if (result.error?.code === 'ENOENT') return t.skip('Python 3 unavailable');
  assert.equal(result.status, 0, result.stderr);
});
