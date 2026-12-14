#!/usr/bin/env node
/**
 * The server playthrough (design/spec/README.md §7): one new member from the invitation to the end of the 半月編, through
 * the real API (built dist/main.js) on a real Postgres, as the app calls it — and the real waits: each 24-hour wait is
 * first tried too early (it must be refused), then passed the way a member passes it (〔明日まで待てない〕 where the rules
 * allow it, otherwise the clock moved on 24 hours); the same for the 88 minutes between the 半月編's magics.
 * No AI, money or e-mail is used (no keys are given; the login code comes back in the answer, AUTH_DEMO_SHOW_CODE).
 *
 *   pnpm --filter @obolo/api build && pnpm --filter @obolo/api db:migrate   (DATABASE_URL of a test database)
 *   DATABASE_URL=postgres://postgres:postgres@localhost:5432/obolo node apps/api/scripts/e2e/playthrough.mjs
 *
 * Exit 0 = the whole way worked; any refusal that should not happen (or a wait that was NOT enforced) fails with the step.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const apiDir = join(here, '..', '..');
const shared = await import(join(apiDir, '..', '..', 'packages', 'shared', 'dist', 'index.js'));
const { JOURNEY_DONE, JOURNEY_PAYMENT, JOURNEY_WAIT_MS, HALF_STEPS, HALF_WAIT_MS, MEDIA_CONSENT_VERSION, journeyWaitSkippable } = shared;

const PORT = Number(process.env.E2E_API_PORT ?? 8099);
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = 'e2e-admin-token-' + Math.random().toString(36).slice(2);
const clockFile = join(mkdtempSync(join(tmpdir(), 'obolo-e2e-')), 'clock');
let offset = 0;
writeFileSync(clockFile, '0');

const api = spawn(process.execPath, ['--import', join(here, 'clock.mjs'), 'dist/main.js'], {
  cwd: apiDir,
  env: {
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    PORT: String(PORT),
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/obolo',
    MIGRATE_ON_START: 'true',
    ADMIN_TOKEN: ADMIN,
    AUTH_DEMO_SHOW_CODE: 'true',
    EMAIL_DRIVER: 'console',
    QUEUE_DRIVER: 'inline',
    E2E_CLOCK_FILE: clockFile,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const log = [];
api.stdout.on('data', (b) => log.push(String(b)));
api.stderr.on('data', (b) => log.push(String(b)));

const steps = [];
const ok = (s) => {
  steps.push(s);
  console.log(`  ok  ${s}`);
};
const fail = (s, e) => {
  console.error(`FAIL  ${s}\n      ${e instanceof Error ? e.message : String(e)}`);
  console.error('--- API log (last 40 lines) ---\n' + log.join('').split('\n').slice(-40).join('\n'));
  api.kill();
  process.exit(1);
};

/** move the API's clock on (it reads the file when it changes) */
async function later(ms, why) {
  offset += ms;
  writeFileSync(clockFile, String(offset));
  await new Promise((r) => setTimeout(r, 400));
  ok(`clock +${Math.round(ms / 60000)} min (${why})`);
}

let token = '';
async function call(method, path, body, { expect = 200, admin = false } = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(admin ? { 'x-admin-token': ADMIN } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  const json = text ? JSON.parse(text) : null;
  const want = Array.isArray(expect) ? expect : [expect];
  if (!want.includes(r.status)) throw new Error(`${method} ${path} → ${r.status} (wanted ${want.join('/')}) ${text.slice(0, 300)}`);
  return { status: r.status, json };
}

async function up() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${BASE}/healthz`);
      if (r.ok) return;
    } catch {
      /* not yet */
    }
    if (api.exitCode !== null) fail('the API starts', `it stopped (exit ${api.exitCode})`);
    await new Promise((r) => setTimeout(r, 500));
  }
  fail('the API starts', 'no answer on /healthz in 60 s');
}

const step = async (name, fn) => {
  try {
    const v = await fn();
    ok(name);
    return v;
  } catch (e) {
    fail(name, e);
  }
};

await up();
ok('API up (migrations applied)');

const email = `e2e+${Date.now()}@example.com`;
// 1. the invitation (as an operator issues it) and the login with the code
const invite = await step('invitation issued', async () => (await call('POST', '/admin/invites', { email, inviterName: 'MIKIE⭐︎DRILL' }, { admin: true, expect: [200, 201] })).json);
void invite;
const code = await step('login code asked', async () => {
  const { json } = await call('POST', '/auth/request-code', { email });
  if (!json.devCode) throw new Error('no code in the answer (AUTH_DEMO_SHOW_CODE)');
  return json.devCode;
});
const verified = await step('login code given', async () => {
  const { json } = await call('POST', '/auth/verify', { email, code });
  if (json.kind !== 'invited') throw new Error(`kind ${json.kind}, wanted invited`);
  return json;
});
await step('invitation accepted with a name and a birth year', async () => {
  const { json } = await call('POST', `/invites/${verified.inviteCode}/accept`, { displayName: 'テスト', birthYear: 2008 });
  token = json.token;
  if (!token) throw new Error('no session');
});
await step('terms agreed', async () => call('POST', '/me/consent', { version: MEDIA_CONSENT_VERSION, media: true }));

const me = async () => (await call('GET', '/me')).json;

// 2. the first trip: every day finished, every wait kept
let guard = 0;
for (let m = await me(); m.journeyDay < JOURNEY_DONE; m = await me()) {
  if (++guard > 20) fail('the first trip ends', 'more than 20 days');
  const day = m.journeyDay;
  if (day === JOURNEY_PAYMENT)
    await step(`day ${day}: the Eclipse (demo order, no charge)`, async () => {
      const { json } = await call('POST', '/me/order', {}, { expect: [200, 201] });
      if (!json.orderedAt) throw new Error('not ordered');
    });
  await step(`day ${day}: finished`, async () => {
    const { json } = await call('POST', '/me/journey/complete', { day, answers: { e2e: 'done' } }, { expect: [200, 201] });
    if (!json.journeyCompletedAt) throw new Error('journeyCompletedAt not set');
  });
  // too early: the next day must not open by itself
  const early = await call('POST', '/me/journey/advance', { skip: false }, { expect: [200, 201, 409] });
  if (early.status !== 409) {
    ok(`day ${day}: the next day opens at once (no wait after this day)`);
    continue;
  }
  ok(`day ${day}: the next day refused before 24 hours (NOT_YET)`);
  // both ways a member passes a wait: the skip button after the odd days, waiting the 24 hours out after the even ones
  if (journeyWaitSkippable(day) && day % 2 === 1) {
    await step(`day ${day}: 〔明日まで待てない〕`, async () => call('POST', '/me/journey/advance', { skip: true }, { expect: [200, 201] }));
  } else {
    if (!journeyWaitSkippable(day)) await step(`day ${day}: the skip is refused here (as the rules say)`, async () => call('POST', '/me/journey/advance', { skip: true }, { expect: 409 }));
    await step(`day ${day}: still closed 23 hours later`, async () => {
      await later(JOURNEY_WAIT_MS - 3_600_000, `day ${day}: 23 hours`);
      await call('POST', '/me/journey/advance', { skip: false }, { expect: 409 });
    });
    await later(3_600_000 + 60_000, `day ${day}: the last hour`);
    await step(`day ${day}: the next day opens after the wait`, async () => call('POST', '/me/journey/advance', { skip: false }, { expect: [200, 201] }));
  }
}
const done = await me();
if (!done.orderedAt) fail('the first trip ends as Obolo Order', 'orderedAt missing');
ok(`the first trip done (journeyDay ${done.journeyDay}, Obolo Order)`);

// 3. the 半月編: {bati2}'s birth, then the eight magics, 88 minutes apart
await step('半月編: the egg chosen, {bati2} born', async () => call('POST', '/me/half/born', { egg: 'winter' }));
for (let n = 1; n <= HALF_STEPS; n++) {
  if (n > 1) {
    await step(`半月編: magic ${n} refused before 88 minutes (HALF_WAIT)`, async () => call('POST', `/me/half/learned/${n}`, undefined, { expect: 409 }));
    await later(HALF_WAIT_MS + 60_000, `the 88 minutes before magic ${n}`);
  }
  await step(`半月編: magic ${n} learned`, async () => call('POST', `/me/half/learned/${n}`));
}
const half = (await call('GET', '/me/half')).json;
if (half.rank !== 'half' || half.step !== HALF_STEPS) fail('ハーフムーン reached', JSON.stringify(half));
ok('ハーフムーン reached (rank half) — the end of the story written so far');

api.kill();
console.log(`\nPLAYTHROUGH OK — ${steps.length} steps`);
process.exit(0);
