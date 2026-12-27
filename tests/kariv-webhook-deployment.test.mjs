import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';

const webhook = readFileSync(new URL('../scripts/webhook-server.cjs', import.meta.url), 'utf8');
const deploy = readFileSync(new URL('../scripts/deploy.sh', import.meta.url), 'utf8');
const push = { ref: 'refs/heads/main', deleted: false, after: 'a'.repeat(40), repository: { full_name: 'mdaniel744/kariv-glamour' } };

function receiver() {
  const secret = 'local-test';
  const calls = [];
  let handle;
  const mocks = {
    http: { createServer(fn) { handle = fn; return { listen() {} }; } },
    child_process: { execFile(cmd, args) { calls.push([cmd, ...args]); } },
    crypto: process.getBuiltinModule('crypto'),
    path: { join: (...parts) => parts.join('/') },
  };
  compileFunction(webhook, ['require', '__dirname', 'process'])(key => mocks[key], 'scripts', { env: { WEBHOOK_SECRET: secret } });
  function send(data, event = 'push', signed = true, form = false) {
    const body = typeof data === 'string' ? data : JSON.stringify(data);
    const bytes = Buffer.from(form ? new URLSearchParams({ payload: body }).toString() : body);
    const signature = createHmac('sha256', signed ? secret : 'wrong').update(bytes).digest('hex');
    const req = Object.assign(new EventEmitter(), { method: 'POST', headers: {
      'x-hub-signature-256': 'sha256=' + signature, 'x-github-event': event,
      'content-type': form ? 'application/x-www-form-urlencoded; charset=utf-8' : 'application/json',
    } });
    let status;
    handle(req, { writeHead(code) { status = code; }, end() {} });
    req.emit('data', bytes);
    req.emit('end');
    return status;
  }
  return { calls, send };
}

test('only signed, nondeleted pushes to the expected main branch launch the webhook path', () => {
  const { calls, send } = receiver();
  assert.equal(send(push, 'push', false), 401);
  assert.equal(send(push, 'ping'), 200);
  for (const bad of ['{', 'null', {}, { ...push, deleted: true }, { ...push, deleted: undefined },
    { ...push, ref: 'refs/tags/main' }, { ...push, ref: 'refs/heads/audit/test' },
    { ...push, after: '0'.repeat(40) }, { ...push, after: 'invalid' }, { ...push, repository: { full_name: 'owner/other' } }]) {
    assert.equal(send(bad), 200);
  }
  assert.equal(calls.length, 0);
  assert.equal(send(push), 200);
  assert.equal(send(push, 'push', true, true), 200);
  assert.deepEqual(calls, Array(2).fill(['bash', 'scripts/deploy.sh', '--webhook']));
});

test('Git excludes documentation, QA and tests but still detects any runtime change in a mixed push', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'kariv-hook-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  const excludes = Array.from(deploy.matchAll(/'(:\(exclude[^']+)'/g), m => m[1]);
  assert.equal(git('init', '--quiet').status, 0);
  const add = p => {
    mkdirSync(dirname(join(cwd, p)), { recursive: true });
    writeFileSync(join(cwd, p), 'changed\n');
    assert.equal(git('add', '--', p).status, 0);
  };
  const differs = () => git('diff', '--cached', '--quiet', '--no-renames', '--', '.', ...excludes).status;
  for (const name of ['.github/workflows/check.yml', 'docs/a/b.txt', 'tests/example.test.mjs', 'scripts/crawl_seo.py', 'README.md']) add(name);
  assert.equal(differs(), 0);
  add('src/lib/seo.js');
  assert.equal(differs(), 1);
});

test('manual builds, previous failures, stale build IDs and failed health checks cannot be skipped', { skip: process.platform === 'win32' }, t => {
  const cwd = mkdtempSync(join(tmpdir(), 'kariv-smoke-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, '.next'));
  const script = deploy.replace('cd /var/www/kariv', 'cd .').replace('/var/lock/kariv-storefront-deploy.lock', 'local.lock');
  const harness = `
    flock(){ :; }
    sleep(){ :; }
    git(){
      case "$1 $2" in
        "pull --ff-only") echo pulled ;;
        "rev-parse HEAD") echo aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ;;
        "rev-parse --git-path") echo marker ;;
        "diff --quiet") return "$DIFF" ;;
      esac
    }
    node(){ echo test; }
    npm(){ echo building; echo build1 >.next/BUILD_ID; }
    pm2(){ echo restarted; }
    curl(){ echo "$STATUS"; }
  `;
  const run = (args = ['--webhook'], status = '200', diff = '0') => spawnSync('bash', ['-c', harness + script, 'deploy', ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, STATUS: status, DIFF: diff },
  });
  assert.match(run().stdout, /restarted/);
  assert.match(run().stdout, /pulled[\s\S]*Keeping the running storefront/);
  assert.match(run([]).stdout, /restarted/);
  assert.match(run(undefined, '200', '1').stdout, /restarted/);
  writeFileSync(join(cwd, '.next/BUILD_ID'), 'changed');
  assert.match(run().stdout, /restarted/);
  assert.equal(run(undefined, '502').status, 1);
  assert.match(run().stdout, /restarted/);
});
