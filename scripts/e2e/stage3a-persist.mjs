// Stage 3A, end to end, LOCAL ONLY (no deploy, no network beyond 127.0.0.1, no money, nothing real, synthetic cartoons only):
//   core dev:local (PGlite; COLLECT_CORE + PLACE_CORE on, uploads to this process) + the web dev server pointed at it
//   1. WORKS: a member makes two works (upload -> save with an Idempotency-Key; the same key twice = the same work), one flown to Jupiter  -> Bluena's "made" row shows both, the own planet has the flying one
//   2. COLLECT: a friend sends a picture in the chat and posts a work; the member keeps both -> the "collected" row; keeping twice changes nothing
//   3. PLACEMENT: two items placed on the member's own planet are loaded from the CORE (not localStorage) in the 3D plaza
//   4. another device makes a folder -> a reload shows it; the friend UNSENDS the picture -> the member's saved copy is gone (policy A); a deleted work leaves the shelf
// Run (one heavy job at a time):  flock /tmp/claude-0/heavy.lock node scripts/e2e/stage3a-persist.mjs
// Env: OUT (default /tmp/claude-0/stage3a-out), CORE_PORT (8092), WEB_PORT (3852), PW_ROOT (/opt/node-tools/), PW_CHROME (/opt/pw-browsers/chromium-1243/chrome-linux64/chrome)
// Servers are started as detached process groups and stopped by their pid (never pkill). The character of this script mirrors stage1-journey.mjs.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/stage3a-out';
const CORE_PORT = process.env.CORE_PORT ?? '8092';
const WEB_PORT = process.env.WEB_PORT ?? '3852';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const sharp = createRequire(resolve(ROOT, 'apps/core/package.json'))('sharp');
mkdirSync(OUT + '/video', { recursive: true });

const procs = [];
const stopAll = () => { for (const p of procs) { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* gone */ } } };
process.on('exit', stopAll);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stopAll(); process.exit(1); });
function start(cmd, args, cwd, env) {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = ''; const sink = (d) => { buf += d.toString(); }; p.stdout.on('data', sink); p.stderr.on('data', sink);
  procs.push(p);
  return { p, out: () => buf };
}
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await new Promise((r) => setTimeout(r, 300)); } };

const core = start('pnpm', ['--filter', '@obolo/core', 'dev:local'], ROOT, { PORT: CORE_PORT, LOG_LEVEL: 'warn' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 120000, 'core ready');
console.log('core ready', ready.url, 'pid', core.p.pid);
const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
await until(async () => { try { return (await fetch(`${WEB}/lab/moon`)).ok; } catch { return false; } }, 240000, 'web ready');
console.log('web ready', WEB, 'pid', web.p.pid);

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };

// ---- the core's API as a member (dev login), the way the app calls it
const api = async (as, method, path, body, headers = {}) => {
  const r = await fetch(CORE + path, { method, headers: { 'x-dev-user': as, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, json: text ? JSON.parse(text) : null };
};
// a synthetic cartoon (never a real person): a coloured sky with a moon and a star, drawn as SVG and rasterised to webp
const cartoon = async (bg, fg, label) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${bg}"/><circle cx="170" cy="190" r="90" fill="${fg}"/><circle cx="215" cy="165" r="80" fill="${bg}"/><polygon points="360,120 378,170 430,172 388,204 404,255 360,224 316,255 332,204 290,172 342,170" fill="#fff6b8"/><rect x="60" y="380" width="392" height="70" rx="35" fill="${fg}" opacity="0.7"/><text x="256" y="428" font-size="40" text-anchor="middle" fill="#fff" font-family="sans-serif">${label}</text></svg>`)).webp({ quality: 80 }).toBuffer();
const upload = async (as, bytes) => {
  const sha = createHash('sha256').update(bytes).digest('hex');
  const reg = await api(as, 'POST', '/v1/media', { kind: 'image', mime: 'image/webp', bytes: bytes.length, sha256: sha });
  if (reg.json.state !== 'ready') {
    const put = await fetch(reg.json.uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/webp' }, body: bytes });
    if (!put.ok) throw new Error('dev upload failed ' + put.status);
    const done = await api(as, 'POST', `/v1/media/${reg.json.mediaId}/complete`);
    if (done.status !== 200) throw new Error('media complete ' + JSON.stringify(done));
  }
  return reg.json.mediaId;
};

const me = ready.viewerId;
let friend, friendName;
try {
  const ring = await api(me, 'GET', '/v1/me/moon/friends');
  friend = ring.json.items[0].userId; friendName = ring.json.items[0].displayName;

  // ---- 1. works
  const m1 = await upload(me, await cartoon('#2c3478', '#ffd67a', 'そらいろ'));
  const m2 = await upload(me, await cartoon('#7a3f8f', '#ffc2e0', 'つきの え'));
  const w1 = await api(me, 'POST', '/v1/works', { kind: 'art', title: 'そらいろ', mediaId: m1 }, { 'idempotency-key': 'e2e-work-0001' });
  const w1b = await api(me, 'POST', '/v1/works', { kind: 'art', title: 'そらいろ', mediaId: m1 }, { 'idempotency-key': 'e2e-work-0001' });
  const w2 = await api(me, 'POST', '/v1/works', { kind: 'art', title: 'つきの え', mediaId: m2, post: true }, { 'idempotency-key': 'e2e-work-0002' });
  check('works: saved by the core (201), the same Idempotency-Key returns the same work (200)', w1.status === 201 && w1b.status === 200 && w1.json.id === w1b.json.id);
  check('works: a posted work flies on Jupiter, a private one has no planet', w2.json.planet === 'jupiter' && w2.json.flying === true && w1.json.planet === null);
  const mine = await api(me, 'GET', '/v1/me/works');
  check('works: GET /v1/me/works lists both (newest first)', mine.json.items.map((x) => x.title).join() === 'つきの え,そらいろ');
  const fly = await api(me, 'GET', `/v1/plazas/${me}/jupiter/flying`);
  check('works: the own planet shows the flying work', fly.json.items.length === 1 && fly.json.items[0].id === w2.json.id);

  // ---- 2. collect: a friend sends a picture and posts a work
  const dm = await api(me, 'POST', '/v1/threads/dm', { friendId: friend });
  const fm = await upload(friend, await cartoon('#1f6f78', '#ffe9a8', 'ともだち'));
  const sent = await api(friend, 'POST', `/v1/threads/${dm.json.id}/messages`, { kind: 'image', mediaId: fm }, { 'idempotency-key': 'e2e-friend-msg-1' });
  const fw = await upload(friend, await cartoon('#a8472f', '#fff0c0', 'ともだちの え'));
  const fwork = await api(friend, 'POST', '/v1/works', { kind: 'art', title: 'ともだちの え', mediaId: fw, post: true }, { 'idempotency-key': 'e2e-friend-work-1' });
  const k1 = await api(me, 'POST', '/v1/me/collects', { messageId: sent.json.id });
  const k1b = await api(me, 'POST', '/v1/me/collects', { messageId: sent.json.id });
  const k2 = await api(me, 'POST', '/v1/me/collects', { workId: fwork.json.id });
  check('collect: a received picture is kept (201), keeping twice changes nothing (200, already)', k1.status === 201 && k1b.status === 200 && k1b.json.already === true && k1.json.item.id === k1b.json.item.id);
  check('collect: a friend\'s public work is kept', k2.status === 201 && k2.json.item.title === 'ともだちの え');

  // ---- 3. placement
  const p1 = await api(me, 'PUT', '/v1/me/placements/s1', { item: 'cloud-cushion', rot: 0 });
  const p2 = await api(me, 'PUT', '/v1/me/placements/s3', { item: 'moon-lamp', rot: 2 });
  check('placement: two items saved by the core (schema v2, rotation 0..7)', p1.status === 200 && p2.status === 200 && p2.json.doc.items.length === 2 && p2.json.doc.v === 2);

  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, recordVideo: { dir: OUT + '/video/raw', size: { width: 390, height: 844 } } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  const seen = [];
  page.on('response', (r) => { const u = r.url(); if (u.startsWith(CORE) && /\/v1\/me\/(bluena|placements|collect-folders)/.test(u)) seen.push(`${r.request().method()} ${new URL(u).pathname} ${r.status()}`); });
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const hideDev = () => page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  const openShelf = async (url) => {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 180000 }); await hideDev();
    await page.waitForSelector('[data-bluena-button]', { timeout: 60000 });
    await page.click('[data-bluena-button]');
    await page.waitForSelector('[data-shelf-sheet]', { timeout: 20000 });
    await page.waitForTimeout(2500);
  };
  const shelfImgs = () => page.evaluate(() => [...document.querySelectorAll('[data-shelf-sheet] img')].map((i) => i.getAttribute('src') ?? '').filter((s) => s.includes('/dev-media/')).length);
  const MOON = `${WEB}/lab/moon?core=1&coreUser=${me}`;
  try {
    // Bluena: made + collected come from the core
    await openShelf(MOON); await shot('01-bluena-from-core');
    const n1 = await shelfImgs();
    check('Bluena (?core=1): the shelf draws the core\'s works (2 made + 2 collected thumbnails)', n1 >= 4, `thumbnails=${n1}`);
    check('Bluena (?core=1): the shelf was loaded with GET /v1/me/bluena', seen.some((s) => s.startsWith('GET /v1/me/bluena 200')));

    // another device makes a folder holding two works; a reload shows it
    const f = await api(me, 'POST', '/v1/me/collect-folders', { title: 'おきにいり' }, { 'idempotency-key': 'e2e-folder-0001' });
    await api(me, 'POST', `/v1/me/collect-folders/${f.json.folder.id}/items`, { itemId: w2.json.id });
    await api(me, 'POST', `/v1/me/collect-folders/${f.json.folder.id}/items`, { itemId: k1.json.item.id });
    await openShelf(MOON); await shot('02-after-reload-with-folder');
    const rows = await page.evaluate(() => document.querySelectorAll('[data-shelf-row]').length);
    check('Bluena: a folder made on another device shows after a reload (3 rows: made, collected, おきにいり)', rows >= 3, `rows=${rows}`);

    // the friend UNSENDS the picture: policy A, the saved copy goes
    const del = await fetch(`${CORE}/v1/threads/${dm.json.id}/messages/${sent.json.id}`, { method: 'DELETE', headers: { 'x-dev-user': friend } });
    const shelf = await api(me, 'GET', '/v1/me/bluena');
    check('unsend (policy A): the friend unsends, the member\'s saved copy and its folder entry are gone', del.status === 204 && !shelf.json.collected.some((x) => x.fromMessage === sent.json.id) && shelf.json.folders[0].items.length === 1);
    await openShelf(MOON); await shot('03-after-friend-unsent');
    const n3 = await shelfImgs();
    check('unsend: after a reload the shelf has the one collected thumbnail left (made 2 + collected 1 + folder 1)', n3 === 4, `before=${n1} after=${n3}`);

    // delete a work: gone from the shelf and the planet
    const dw = await api(me, 'DELETE', `/v1/works/${w1.json.id}`);
    const after = await api(me, 'GET', '/v1/me/bluena');
    check('works: delete (204) removes it from Bluena\'s made row', dw.status === 204 && !after.json.made.some((x) => x.id === w1.json.id));

    // placement: the 3D plaza loads the layout from the core, not localStorage
    seen.length = 0;
    await page.goto(`${WEB}/lab/moon3d?core=1&coreUser=${me}&place=1&debug=0`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await hideDev();
    await page.waitForSelector('canvas', { timeout: 90000 }).catch(() => {});
    await until(() => seen.some((s) => s.startsWith('GET /v1/me/placements 200')), 90000, 'placements fetched from the core').catch(() => {});
    await page.waitForTimeout(9000); await shot('04-plaza-placed-items');
    const ls = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('moon3d.place')));
    check('placement (?core=1&place=1): the plaza asked the core for the layout', seen.some((s) => s.startsWith('GET /v1/me/placements 200')), seen.join(' | '));
    check('placement: nothing is kept in localStorage (the layout is the server\'s)', ls.length === 0, ls.join(','));
    await page.click('[data-place-toggle]').catch(() => {}); await page.waitForTimeout(1500); await shot('05-plaza-edit-mode');
    // the same plaza for a member with NOTHING placed (the friend): the right-hand floor is empty, so the picture differs where the member's cushion stands
    const plaza = async (user, name) => {
      await page.goto(`${WEB}/lab/moon3d?core=1&coreUser=${user}&place=1&debug=0`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await hideDev();
      await page.waitForSelector('canvas', { timeout: 90000 }).catch(() => {});
      await page.waitForTimeout(11000); await shot(name);
    };
    await plaza(friend, '06-plaza-friend-nothing-placed');
    await plaza(me, '07-plaza-member-again');
    const region = async (n) => sharp(`${OUT}/${n}.png`).extract({ left: 700, top: 2100, width: 470, height: 430 }).raw().toBuffer();
    const meanDiff = async (a, b) => { const [x, y] = [await region(a), await region(b)]; let t = 0; for (let i = 0; i < x.length; i++) t += Math.abs(x[i] - y[i]); return t / x.length; };
    const same = await meanDiff('04-plaza-placed-items', '07-plaza-member-again');
    const other = await meanDiff('04-plaza-placed-items', '06-plaza-friend-nothing-placed');
    check('placement: the member\'s plaza differs from an empty one where the placed items stand, and matches itself after a reload', other > same * 2 && other > 3, `same-member diff=${same.toFixed(2)} other-member diff=${other.toFixed(2)}`);
  } catch (e) { console.log('ERROR browser', e.message); results.push({ name: 'browser part', ok: false }); await shot('zz-error').catch(() => {}); }
  const v = page.video();
  await ctx.close();
  try { renameSync(await v.path(), `${OUT}/video/stage3a-persist-390x844.webm`); } catch { /* */ }
  await browser.close();
} catch (e) { console.log('ERROR', e.message); results.push({ name: 'api part', ok: false }); }
stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, bad.length ? 'FAILED' : 'OK');
process.exit(bad.length ? 1 : 0);
