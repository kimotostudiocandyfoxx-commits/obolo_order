// Stage 5A end to end, LOCAL ONLY (no deploy, no network beyond 127.0.0.1, no money): the new world's front door /enter and the real 3D Moon plaza, two synthetic accounts.
//   core dev:local (PGlite, console mail) + the web dev server  ->
//   A: /enter without the flag (nothing requested) -> with ?core=1 -> login (はじめて) -> profile flow -> plaza (empty state) ;  B: the same in its own context
//   A shows a friend code, B types it -> the plaza of A gets B (poll) -> tap B (fly, tap again) -> the real duo chat with the hand-over -> A sends, B (plaza) sees the unread mark and answers
//   -> back to the plaza -> navigation (ダチ, チャット pad, ブルーナ, プロフィール, ログアウト) -> offline / failed core states.
// Run (one heavy job at a time):  flock /tmp/claude-0/heavy.lock node scripts/e2e/stage5a-entry.mjs
// Env: OUT (default /tmp/claude-0/s5a-out), CORE_PORT (8096), WEB_PORT (3862), WEB_URL (use a running web instead of starting one), PW_ROOT, PW_CHROME. Servers are stopped by their pid (never pkill).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/s5a-out';
const CORE_PORT = process.env.CORE_PORT ?? '8096';
const WEB_PORT = process.env.WEB_PORT ?? '3862';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = process.env.WEB_URL ?? `http://localhost:${WEB_PORT}`;
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
mkdirSync(OUT + '/video', { recursive: true });

const procs = [];
const stopAll = () => { for (const p of procs) { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* gone */ } } };
process.on('exit', stopAll);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stopAll(); process.exit(1); });
function start(cmd, args, cwd, env) {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = ''; const sink = (d) => { buf += d.toString(); };
  p.stdout.on('data', sink); p.stderr.on('data', sink); procs.push(p);
  return { p, out: () => buf };
}
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await new Promise((r) => setTimeout(r, 300)); } };

const core = start('pnpm', ['--filter', '@obolo/core', 'dev:local'], ROOT, { PORT: CORE_PORT, LOG_LEVEL: 'warn' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 120000, 'core ready');
const invites = ready.inviteCodes?.codes ?? ready.inviteCodes;
const inviteOf = (n) => { const c = invites[n]; return typeof c === 'string' ? c : c.code; };
console.log('core ready', ready.url, 'pid', core.p.pid);
const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; while ((m = re.exec(core.out()))) c = m[1]; return c; };
const nextCode = async (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code in the core terminal');
if (!process.env.WEB_URL) {
  const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', ...(process.env.WEB_WEBPACK ? ['--webpack'] : []), '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
  await until(async () => { try { return (await fetch(`${WEB}/login`)).ok; } catch { return false; } }, 240000, 'web ready');
  console.log('web ready', WEB, 'pid', web.p.pid);
}

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const newCtx = (video) => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, ...(video ? { recordVideo: { dir: OUT + '/video/raw-' + video, size: { width: 390, height: 844 } } } : {}) });
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const coreCalls = (p, box) => p.on('request', (r) => { if (r.url().startsWith(CORE)) box.n++; });
const EMAILS = { a: 'tester.a5@example.test', b: 'tester.b5@example.test' };

/** sign up through the real login page and the profile flow (animal path: the face flags are off on this core); ends on the done screen */
async function signup(page, email, invite, animal, name) {
  const __inv = invite; { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]');
  await page.fill('[data-email]', email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email, null)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]'); await page.waitForTimeout(900);
  await page.waitForTimeout(500); await page.click(`[data-carousel="どうぶつ"] [data-item="${animal}"]`).catch(() => {});
  await page.waitForTimeout(900); await page.click('[data-cta=next]'); await page.waitForTimeout(1800);
  await page.click('[data-colour-item=sky]').catch(() => {}); await page.waitForTimeout(700); await page.click('[data-robe=full]'); await page.waitForTimeout(1000);
  await page.click('[data-cta=next]'); await page.waitForTimeout(1200);
  await page.click('[data-cta=create]'); await page.waitForSelector('[data-done]', { timeout: 30000 }); await page.waitForTimeout(800);
}
const plazaUp = async (page, ms = 120000) => { await page.waitForSelector('[data-moon3d][data-core="1"]', { timeout: ms }); await page.waitForFunction(() => !!window.__moon3d, null, { timeout: ms }); await hide(page); };
const meOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null'));
const ringOf = (page) => page.evaluate(async (core) => { const t = JSON.parse(localStorage.getItem('obolo.core.session')).token; return (await (await fetch(`${core}/v1/me/moon/friends?limit=30`, { headers: { authorization: `Bearer ${t}` } })).json()).items; }, CORE);

let ok = false;
let ctxA, ctxB;
try {
  ctxA = await newCtx('a');
  const A = await ctxA.newPage();
  const net = { n: 0 }; coreCalls(A, net);
  A.on('pageerror', (e) => console.log('A pageerror', e.message));
  const shotA = (n) => A.screenshot({ path: `${OUT}/${n}.png` });

  // ---- 0. the old app is untouched: no flag = no core request, the entry says it is not open
  await A.goto(`${WEB}/enter`, { waitUntil: 'networkidle', timeout: 180000 }); await hide(A);
  await A.waitForSelector('[data-enter-note=off]'); await shotA('00-enter-without-flag');
  check('without ?core=1 the entry is closed and requests nothing from the core', net.n === 0, String(net.n));
  await A.goto(`${WEB}/lab/moon3d`, { waitUntil: 'load', timeout: 180000 }); await A.waitForSelector('[data-moon3d]', { timeout: 120000 });
  check('the plain plaza (no ?core=1) is the demo and asks the core for nothing', net.n === 0 && (await A.getAttribute('[data-moon3d]', 'data-core')) === '0', String(net.n));

  await A.goto(`${WEB}/me?core=1`, { waitUntil: 'load' }); await A.waitForSelector('[data-profile-sheet]'); check('/me exists as a production route', true);
  // ---- 1. A: the front door sends a visitor to login, a first-timer signs up, and lands in the plaza
  await A.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(A);
  await A.waitForURL('**/login**', { timeout: 30000 });
  check('not signed in -> the login page comes first, with its way back to the entry', A.url().includes('next=/enter'), A.url());
  await A.waitForSelector('[data-email]'); check('login is for returning members: no first-timer plate, no invite field', (await A.locator('[data-cta=mode-new]').count()) === 0 && (await A.locator('[data-invite]').count()) === 0 && (await A.locator('[data-quiet]').count()) === 1); await shotA('01-login-choose');
  await signup(A, EMAILS.a, inviteOf(0), 3, 'アキ'); await shotA('02-profile-done');
  await A.click('[data-cta=start]');
  await plazaUp(A);
  check('profile done -> the plaza (the entry page), core mode on', A.url().includes('/enter'), A.url());
  await A.waitForTimeout(3500);
  await A.waitForSelector('[data-plaza-note=empty]', { timeout: 30000 });
  check('no friends yet: the quiet guide to the friend codes', (await A.locator('[data-plaza-note=empty] [data-cta=to-dachi]').count()) === 1);
  await shotA('03-plaza-empty');
  const idA = (await meOf(A)).userId;

  // ---- 2. B: the same in its own context (no video)
  ctxB = await newCtx(null);
  const B = await ctxB.newPage();
  B.on('pageerror', (e) => console.log('B pageerror', e.message));
  await B.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await B.waitForURL('**/login**', { timeout: 30000 });
  await signup(B, EMAILS.b, inviteOf(1), 5, 'ビー'); await B.click('[data-cta=start]'); await plazaUp(B); await B.waitForTimeout(2500);
  const idB = (await meOf(B)).userId;
  check('B signed up and reached the plaza', !!idB && idB !== idA);

  // ---- 3. friends: A shows a code through the navigation (ダチ), B types it
  await A.click('[data-nav-toggle]'); await shotA('04-nav-open'); await A.click('[data-nav=dachi]'); await A.waitForURL('**/friends**'); await hide(A);
  // stage 5E: the default way is the friend LINK (QR + one button); B opens the link and taps once
  await A.waitForSelector('[data-cta=become-friends]'); await A.click('[data-cta=become-friends]'); await A.waitForURL('**/friends/new**'); await hide(A);
  await A.waitForSelector('[data-become-qr]', { timeout: 30000 });
  const linkA = (await A.textContent('[data-friend-link]')).trim(); await shotA('05-dachi-link');
  await B.goto(`${WEB}${new URL(linkA).pathname}`, { waitUntil: 'load' }); await hide(B); await B.waitForSelector('[data-cta=confirm]', { timeout: 30000 });
  await B.click('[data-cta=confirm]'); await B.waitForSelector('[data-friend-link=done]', { timeout: 20000 });
  check('B became a friend of A with the link', (await ringOf(B)).some((f) => f.userId === idA));
  await A.goto(`${WEB}/friends`, { waitUntil: 'load' }); await hide(A); await A.waitForSelector('[data-cta=to-plaza]');
  check('the dachi page has the way back to the plaza', (await A.locator('[data-cta=to-plaza]').count()) === 1);
  await A.click('[data-cta=to-plaza]'); await plazaUp(A);

  // ---- 4. A's plaza gets B by polling (no reload)
  await A.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === '1', null, { timeout: 40000 });
  check('the plaza of A shows the new friend after the next poll (no reload)', true);
  await A.waitForSelector('[data-plaza-note]', { state: 'detached', timeout: 10000 }).catch(() => {});
  await A.waitForTimeout(6000); await shotA('06-plaza-with-friend');
  check('the empty guide is gone once there is a friend', (await A.locator('[data-plaza-note=empty]').count()) === 0);

  // ---- 5. tap B in the plaza: the first tap flies to them, the second opens the real duo chat with the hand-over
  await A.evaluate((id) => window.__moon3d.tap({ kind: 'friend', id }), idB); await A.waitForTimeout(3500); await shotA('07-after-first-tap');
  await A.evaluate((id) => window.__moon3d.tap({ kind: 'friend', id }), idB);
  await A.waitForSelector('[data-moonchat-host]', { timeout: 40000 }); await A.waitForTimeout(3500); await shotA('08-chat-open');
  check('second tap: the flat duo chat is up over the plaza', (await A.locator('[data-moonchat-host]').count()) === 1);
  // type a line (the keyboard composer) and send
  await A.evaluate(() => document.querySelector('[data-moonchat-host] [data-cta=keyboard], [data-moonchat-host] [aria-label*="キーボード"]')?.click());
  await A.waitForTimeout(800);
  const input = A.locator('[data-moonchat-host] textarea, [data-moonchat-host] input[type=text]').first();
  if (await input.count()) { await input.fill('こんにちは、ビー'); await input.press('Enter'); await A.waitForTimeout(2500); await shotA('09-chat-sent'); }
  const sent = await A.evaluate(async ({ core, id }) => { const t = JSON.parse(localStorage.getItem('obolo.core.session')).token; const h = { authorization: `Bearer ${t}` }; const th = await (await fetch(`${core}/v1/me/threads?limit=20`, { headers: h })).json(); const d = (th.items ?? []).find((x) => x.type === 'dm' && x.members.some((m) => m.userId === id)); if (!d) return null; const ms = await (await fetch(`${core}/v1/threads/${d.id}/messages?limit=10`, { headers: h })).json(); return (ms.items ?? []).map((m) => m.text); }, { core: CORE, id: idB });
  check('the line A typed in the plaza chat reached the core thread with B', Array.isArray(sent) && sent.includes('こんにちは、ビー'), JSON.stringify(sent));

  // ---- 6. B (in the plaza) sees the unread and replies; A is still in the chat; then A goes back to the plaza
  await B.goto(`${WEB}/enter`, { waitUntil: 'load' }); await plazaUp(B);
  await B.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === '1', null, { timeout: 40000 });
  await B.waitForFunction(() => document.querySelector('[data-badge]') !== null, null, { timeout: 40000 }).catch(() => {});
  check('B\'s plaza shows the unread mark over A', (await B.locator('[data-badge]').count()) === 1);
  const unreadB = (await ringOf(B)).find((f) => f.userId === idA)?.unread ?? 0;
  check('B has an unread from A in the ring (the plaza mark)', unreadB >= 1, String(unreadB));
  await B.screenshot({ path: `${OUT}/10-B-plaza-unread.png` });
  // B answers through the core (B's phone); A is still in the chat and sees it arrive
  const reply = await B.evaluate(async ({ core, id }) => { const t = JSON.parse(localStorage.getItem('obolo.core.session')).token; const h = { authorization: `Bearer ${t}`, 'content-type': 'application/json' }; const th = await (await fetch(`${core}/v1/threads/dm`, { method: 'POST', headers: h, body: JSON.stringify({ friendId: id }) })).json(); const r = await fetch(`${core}/v1/threads/${th.id}/messages`, { method: 'POST', headers: { ...h, 'idempotency-key': 'e2e-reply-1' }, body: JSON.stringify({ kind: 'text', text: 'こんにちは、アキ' }) }); return r.status; }, { core: CORE, id: idA });
  check('B answered through the core', reply === 201 || reply === 200, String(reply));
  await A.waitForFunction(() => (document.querySelector('[data-moonchat-host]')?.textContent ?? '').includes('こんにちは、アキ'), null, { timeout: 30000 }).catch(() => {});
  await A.waitForTimeout(2500); await shotA('09b-chat-reply-arrived');
  check('the plaza chat shows the answer (polling)', ((await A.textContent('[data-moonchat-host]')) ?? '').includes('こんにちは、アキ'));
  // back to the plaza: the chat's back button (or Escape)
  await A.keyboard.press('Escape'); await A.waitForTimeout(2500);
  if (await A.locator('[data-moonchat-host]:not([data-leaving="1"])').count()) await A.evaluate(() => document.querySelector('[data-moonchat-host] [aria-label*="もどる"], [data-moonchat-host] [data-cta=back]')?.click());
  await A.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-phase') === 'plaza' && !document.querySelector('[data-moonchat-host]'), null, { timeout: 30000 });
  check('leaving the chat returns to the plaza', true); await A.waitForTimeout(2000); await shotA('11-back-in-plaza');

  // ---- 7. navigation: チャット = the plaza's own list, ブルーナ, プロフィール, ログアウト
  await A.click('[data-nav-toggle]'); await A.click('[data-nav=chat]'); await A.waitForTimeout(3500); await shotA('12-nav-chat-pad');
  check('チャット opens the summon pad (the plaza\'s chat list)', (await A.evaluate(() => window.__moon3d.world.summon?.phase?.() ?? 'none')) !== 'none');
  await A.evaluate(() => window.__moon3d.world.summon?.close?.()); await A.waitForTimeout(1500);
  await A.click('[data-nav-toggle]'); await A.click('[data-nav=bluena]'); await A.waitForTimeout(2000); await shotA('13-nav-bluena');
  await A.keyboard.press('Escape'); await A.waitForTimeout(800);
  await A.reload({ waitUntil: 'load' }); await plazaUp(A); await A.waitForTimeout(3000);
  await A.click('[data-nav-toggle]'); await A.click('[data-nav=profile]'); await A.waitForSelector('[data-profile-me]'); await A.waitForTimeout(1500); await shotA('14-profile');
  check('the profile sheet shows my name', (await A.textContent('[data-profile-name]')) === 'アキ');
  await A.click('[data-cta=logout]'); await A.waitForURL('**/login**', { timeout: 20000 });
  check('logout clears the core session and goes to the login page', (await A.evaluate(() => localStorage.getItem('obolo.core.session'))) === null); await shotA('15-after-logout');

  // ---- 8. B's views: B reloads and has A in the plaza from the start; failed core = calm states
  await B.reload({ waitUntil: 'load' }); await plazaUp(B); await B.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === '1', null, { timeout: 40000 });
  await B.waitForTimeout(5000); await B.screenshot({ path: `${OUT}/16-B-plaza-friend.png` });
  check('a returning member goes straight to the plaza and the ring is there', true);
  await B.route(`${CORE}/v1/me/moon/friends*`, (r) => r.abort());
  await B.waitForSelector('[data-ring="error"]', { timeout: 60000 });
  await B.waitForSelector('[data-plaza-note=offline]', { timeout: 5000 }); await B.screenshot({ path: `${OUT}/17-B-ring-offline.png` });
  check('ring fails: a calm 「つながらないよ」 with a retry, the plaza stays', (await B.locator('[data-plaza-note=offline] [data-cta=retry]').count()) === 1);
  await B.unroute(`${CORE}/v1/me/moon/friends*`);
  await B.click('[data-plaza-note=offline] [data-cta=retry]'); await B.waitForSelector('[data-ring="ok"]', { timeout: 20000 });
  check('retry brings the ring back', (await B.locator('[data-plaza-note=offline]').count()) === 0);
  await B.route(`${CORE}/v1/me/profile*`, (r) => r.abort());
  await B.goto(`${WEB}/enter`, { waitUntil: 'load' }); await hide(B); await B.waitForSelector('[data-enter-note=offline]', { timeout: 30000 }); await B.screenshot({ path: `${OUT}/18-B-entry-offline.png` });
  check('core down at the front door: a message and a retry, no crash', (await B.locator('[data-cta=retry]').count()) === 1);
  ok = true;
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); console.log('--- core output (tail) ---\n' + core.out().slice(-1500)); }

const pa = ctxA?.pages()[0]; const v = pa?.video();
await ctxA?.close().catch(() => {}); await ctxB?.close().catch(() => {});
try { renameSync(await v.path(), `${OUT}/video/stage5a-A-390x844.webm`); } catch { /* */ }
await browser.close();
stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, ok && !bad.length ? 'OK' : 'FAILED');
process.exit(ok && !bad.length ? 0 : 1);
