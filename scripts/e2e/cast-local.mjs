// Demo cast, LOCAL ONLY (no network beyond 127.0.0.1, no paid call): starts the real core with CAST=1 (scripts/e2e/real-core.ts: the real cast job runs in-process with fake generators) and the real web (next dev),
// then iPhone-portrait stills as the hero: the plaza with 8 friends, the friends list, one chat, plus checks that every friend shows the colour / robe / ears the roster says.
// Run: flock /tmp/claude-0/heavy.lock node scripts/e2e/cast-local.mjs     Env: OUT (/tmp/claude-0/cast-out), CORE_PORT (8101), WEB_PORT (3881)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/cast-out';
const CORE_PORT = process.env.CORE_PORT ?? '8101';
const WEB_PORT = process.env.WEB_PORT ?? '3881';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS ?? '/tmp/claude-0/m3d-tools'}/`)('sharp');
mkdirSync(OUT + '/shots', { recursive: true });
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await sleep(300); } };
const results = []; const check = (n, ok, x = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', n, x); };

const core = start('pnpm', ['exec', 'tsx', '../../scripts/e2e/real-core.ts'], `${ROOT}/apps/core`, { PORT: CORE_PORT, CAST: '1', CAST_OUT: OUT + '/hero.json', FIGURE_FAKE_DELAY_MS: '0' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 420000, 'core ready');
console.log('core ready; cast:', JSON.stringify(ready.cast?.members?.map((m) => `${m.slug}:${m.status}`)));
const H = JSON.parse(readFileSync(OUT + '/hero.json', 'utf8'));
check('cast job: all 8 done', H.result.ok && H.result.members.length === 8 && H.result.members.every((m) => m.status === 'done'));
const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
await until(async () => { try { return (await fetch(`${WEB}/lab/login`)).ok; } catch { return false; } }, 360000, 'web ready');
console.log('web ready');

const get = async (p) => (await fetch(CORE + p, { headers: { authorization: `Bearer ${H.token}` } })).json();
const prof = new Map(); // roster member -> its public look through the REAL core, as the hero sees it
const plazas = await get('/v1/plazas?planet=jupiter&near=me');
const list = Array.isArray(plazas) ? plazas : plazas.items;
check('plaza list as hero: 8 friends (dachi), nobody else', list.length === 8 && list.every((p) => p.relation === 'dachi'), String(list.length));
const threads = await get('/v1/me/threads');
check('inbox: 8 chats, 4 unread each', threads.items.length === 8 && threads.items.every((t) => t.unread === 4), JSON.stringify(threads.items.map((t) => t.unread)));

const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript((s) => { if (!sessionStorage.getItem('c.boot')) { localStorage.setItem('obolo.core.session', JSON.stringify(s)); sessionStorage.setItem('c.boot', '1'); } }, { token: H.token, expiresAt: H.expiresAt, userId: H.userId });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 160)));
const failed = []; page.on('response', (r) => { if (r.status() >= 400 && (r.url().startsWith(CORE) || /dev-media/.test(r.url()))) failed.push(r.status() + ' ' + r.url().replace(WEB, '').slice(0, 90)); });
const shot = (n) => page.screenshot({ path: `${OUT}/shots/${n}.png` });

// 1. plaza with the 8 friends
await page.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 240000 }); await hide(page);
await page.waitForSelector('[data-moon3d][data-core="1"]', { timeout: 180000 }); await page.waitForFunction(() => !!window.__moon3d, null, { timeout: 180000 });
await page.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === '8', null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(4000); await shot('01-plaza-a'); await page.waitForTimeout(5000); await shot('01-plaza-b');
const looks = await page.evaluate(() => { const r = document.querySelector('[data-moon3d]'); const o = { friends: r?.getAttribute('data-friends') }; for (const a of r?.getAttributeNames() ?? []) if (a.startsWith('data-look-')) o[a.slice(10)] = r.getAttribute(a); return o; });
check('plaza shows 8 friends', looks.friends === '8', JSON.stringify(looks.friends));
const ROSTER = {};
for (const m of H.result.members) ROSTER[m.id] = m.slug;
const want = (await Promise.all(list.map(async (p) => ({ id: p.userId, name: p.displayName, color: p.memberColor })))).filter(Boolean);
for (const p of list) {
  const pub = await get(`/v1/users/${p.userId}/profile`).catch(() => null);
  if (pub) prof.set(p.userId, pub);
}
for (const [id, pub] of prof) {
  const k = looks['friend-' + id];
  check(`plaza look of ${pub.displayName} = ${pub.memberColor}|${pub.robeStyle}|${pub.earsId}|${pub.glassesId}`, !!k && k.startsWith(`${pub.memberColor}|${pub.robeStyle}|${pub.earsId ?? ''}|${pub.glassesId ?? ''}`), String(k));
}
// 2. friends list
await page.goto(`${WEB}/friends?core=1`, { waitUntil: 'load', timeout: 120000 }); await hide(page);
await page.waitForSelector('[data-friend]', { timeout: 60000 }); await page.waitForTimeout(3000); await shot('02-friends');
const rows = await page.locator('[data-friend]').count();
check('friends list has 8 rows', rows === 8, String(rows));
// every friend's finished files are really served (2D figure + thumb, 3D head tiers) from the core's media bucket
let filesOk = 0, filesAll = 0;
for (const [, pub] of prof) for (const u of [pub.figureUrl, pub.figureThumbUrl, pub.head3d?.urls?.r, pub.head3d?.urls?.m, pub.head3d?.urls?.s]) { filesAll++; if (u && (await fetch(u)).ok) filesOk++; }
check('every friend has a 2D figure + thumb + 3D head (r / m / s) and the files are served', filesAll === 40 && filesOk === 40, `${filesOk}/${filesAll}`);
// 3. one chat (the first friend) + the inbox
const first = list[0];
await page.goto(`${WEB}/chat?core=1&with=${first.userId}`, { waitUntil: 'load', timeout: 180000 }); await hide(page);
await page.waitForSelector('[data-moonchat]', { timeout: 90000 }); await page.waitForTimeout(2500); await shot('03-chat-a'); await page.waitForTimeout(4000); await shot('03-chat-b');
const body = await page.locator('[data-moonchat]').innerText().catch(() => '');
const dm = await (await fetch(`${CORE}/v1/threads/dm`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${H.token}` }, body: JSON.stringify({ friendId: first.userId }) })).json();
const msgs = await get(`/v1/threads/${dm.id}/messages`);
check('first chat holds 3 text lines + the work card from the friend', (msgs.items ?? []).filter((m) => m.kind === 'text').length === 3 && (msgs.items ?? []).filter((m) => m.kind === 'work').length === 1, JSON.stringify((msgs.items ?? []).map((m) => m.kind)));
await page.goto(`${WEB}/chat?core=1`, { waitUntil: 'load', timeout: 120000 }).catch(() => {}); await hide(page); await page.waitForTimeout(3500); await shot('04-inbox');
check('no failed request to the core or its media (public art files of this sparse checkout are not counted)', failed.length === 0, [...new Set(failed)].slice(0, 5).join(' | '));
await browser.close();
// contact sheet of the stills
const files = ['01-plaza-b', '02-friends', '03-chat-b', '04-inbox'].map((n) => `${OUT}/shots/${n}.png`);
const th = await Promise.all(files.map((f) => sharp(f).resize({ height: 760 }).jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true })));
await sharp({ create: { width: th.reduce((s, t) => s + t.info.width, 0), height: 760, channels: 3, background: '#222' } }).composite(th.map((t, i) => ({ input: t.data, left: th.slice(0, i).reduce((s, x) => s + x.info.width, 0), top: 0 }))).jpeg({ quality: 85 }).toFile(`${OUT}/sheet.jpg`);
writeFileSync(`${OUT}/core.log`, core.out().replace(/"token":"[^"]+"/g, '"token":"…"').slice(-20000));
console.log(results.every(Boolean) ? 'CAST LOCAL OK' : 'CAST LOCAL HAS FAILURES');
stopAll();
process.exit(results.every(Boolean) ? 0 : 1);
