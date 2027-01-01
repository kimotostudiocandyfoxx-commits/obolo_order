// node --test scripts/profileart/par-lib.test.mjs   (no network, no paid calls: a local bare git repo stands in for GitHub)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { admit, tally } from './par-lib.mjs';

const LIB = fileURLToPath(new URL('./par-lib.mjs', import.meta.url));
const f = (name, json) => ({ name, json });

test('admit counts base + job ledgers + open reservations', () => {
  const files = [f('spent-x-job-a.json', { yen: 46.5, entries: [{ id: 'A' }] }), f('spent-x-resv-A.json', { id: 'A', estYen: 46.5 }), f('spent-x-resv-B.json', { id: 'B', estYen: 46.5 })];
  const t = tally(files, 'x');
  assert.equal(t.jobYen, 46.5); assert.equal(t.openYen, 46.5); assert.deepEqual(t.openIds, ['B']); // A is settled, its reservation no longer counts
  assert.equal(admit({ baseYen: 100, files, task: 'x', id: 'C', est: 46.5, total: 240 }).ok, true);  // 100+46.5+46.5+46.5 = 239.5
  assert.equal(admit({ baseYen: 100, files, task: 'x', id: 'C', est: 46.5, total: 239 }).ok, false);
  assert.equal(admit({ baseYen: 0, files, task: 'x', id: 'B', est: 1, total: 999 }).ok, false);      // same id already reserved
});
test('-cut entries settle their parent reservation', () => {
  const t = tally([f('spent-x-job-a.json', { yen: 9, entries: [{ id: 'I-cut' }] }), f('spent-x-resv-I.json', { id: 'I', estYen: 9 })], 'x');
  assert.equal(t.openYen, 0);
});

const sh = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' });
test('8 runners racing for room for 3 jobs: exactly 3 reservations win, never more', async () => {
  const root = mkdtempSync(`${tmpdir()}/par-`), bare = `${root}/remote.git`;
  sh(root, 'init', '-q', '--bare', '-b', 'br', bare);
  const seed = `${root}/seed`; mkdirSync(seed); sh(seed, 'init', '-q', '-b', 'br');
  sh(seed, 'config', 'user.email', 't@t'); sh(seed, 'config', 'user.name', 't');
  mkdirSync(`${seed}/art`); writeFileSync(`${seed}/art/spent-x.json`, JSON.stringify({ yen: 100, entries: [] }));
  sh(seed, 'add', '.'); sh(seed, 'commit', '-q', '-m', 'seed'); sh(seed, 'remote', 'add', 'origin', bare); sh(seed, 'push', '-q', 'origin', 'br');
  const TOTAL = 100 + 3 * 46.5 + 10; // room for exactly three 46.5 jobs
  const worker = `
    import { openGuard } from ${JSON.stringify(LIB)};
    const id = process.env.JOB;
    const G = openGuard({ task: 'x', COMMITTED: 'art', OUT: 'art', DRY: false, ledgerF: 'art/spent-x.json', TOTAL: ${TOTAL}, ids: [id], env: process.env });
    const ok = await G.reserve({ id, estYen: 46.5 }, () => false);
    console.log(ok ? 'WON' : 'LOST');`;
  const runs = [...Array(8)].map((_, i) => new Promise((res, rej) => {
    const dir = `${root}/c${i}`;
    sh(root, 'clone', '-q', '-b', 'br', bare, dir); sh(dir, 'config', 'user.email', 't@t'); sh(dir, 'config', 'user.name', 't');
    const p = spawn('node', ['--input-type=module', '-e', worker], { cwd: dir, env: { ...process.env, PAR: '1', GITHUB_REF_NAME: 'br', GITHUB_RUN_ID: String(i), JOB: `J${i}` } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('exit', () => res(out.trim()));
  }));
  const results = await Promise.all(runs);
  const won = results.filter((r) => r === 'WON').length;
  assert.equal(won, 3, results.join(' | '));
  const chk = `${root}/check`; sh(root, 'clone', '-q', '-b', 'br', bare, chk);
  assert.equal(readdirSync(`${chk}/art`).filter((n) => n.startsWith('spent-x-resv-')).length, 3);
});
test('CLI settle removes reservations that have a job ledger entry', () => {
  const d = mkdtempSync(`${tmpdir()}/par-`);
  writeFileSync(`${d}/spent-x-job-a.json`, JSON.stringify({ yen: 5, entries: [{ id: 'A' }] })); writeFileSync(`${d}/spent-x-resv-A.json`, JSON.stringify({ id: 'A', estYen: 5 })); writeFileSync(`${d}/spent-x-resv-B.json`, JSON.stringify({ id: 'B', estYen: 5 }));
  execFileSync('node', [LIB, 'settle', 'x', d]);
  assert.ok(!existsSync(`${d}/spent-x-resv-A.json`)); assert.ok(existsSync(`${d}/spent-x-resv-B.json`));
});
