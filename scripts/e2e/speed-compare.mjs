// Speed comparison: the Moon plaza (default hero: standing Moon body, walk/run) against the temple gate front, identical scripted input, on-screen numbers (390x844). LOCAL ONLY (see gate-lab.mjs for the servers).
// Run: flock /tmp/claude-0/heavy.lock node scripts/e2e/speed-compare.mjs   Env: OUT, WEB, CORE, CORE_LOG, AREA=gate|hall, REUSE=1
//   (apps/core) PORT=8120 BILLING=1 INVITE_MEMBER=1 ADMIN=1 INVITE_LINK_BASE=http://localhost:3890 pnpm exec tsx ../../scripts/e2e/real-core.ts > $CORE_LOG
//   (apps/web)  NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8120 pnpm exec next dev -p 3890
// Run:  flock /tmp/claude-0/heavy.lock node scripts/e2e/temple.mjs     Env: OUT, CORE, WEB, CORE_LOG, SIZES=390x844,360x740,430x932,820x1180, SHARP (path of the sharp module for the synthetic photo)
// (gate-lab.mjs: copy of the helpers of temple.mjs for the gate-front showpiece QA.)
// Covers: closed without the core flag (no core request) -> login redirect (next=/temple) -> sign up -> the hall (arrival, MONBAN's 3 lines, walking, the 3 stations walk-up + sheets, the rocket hook, exit to the plaza,
// the plaza menu's 「ほんぶへ」 back) -> numbers from renderer.info -> other screen sizes -> the no-WebGL still. Stills + a video of the walk-through are written under OUT.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = process.env.OUT ?? '/tmp/claude-0/tw-out/e2e';
const CORE = process.env.CORE ?? 'http://127.0.0.1:8120';
const WEB = process.env.WEB ?? 'http://localhost:3890';
const CORE_LOG = process.env.CORE_LOG ?? '/tmp/claude-0/tw-out/core.log';
const ADMIN = 'e2e-local-admin-token-0123456789abcdef';
const SIZES = (process.env.SIZES ?? '390x844,360x740,430x932,820x1180').split(',').map((s) => s.split('x').map(Number));
const GATE = process.env.GATE ?? '';
const DSF = Number(process.env.DSF ?? 3);
const TAG = process.env.TAG ?? (GATE || 'gen'); // generated gate is the default now; GATE=proc for the procedural one
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
mkdirSync(`${OUT}/shots`, { recursive: true }); mkdirSync(`${OUT}/video`, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, what) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timeout: ${what}`); await sleep(250); } };
const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); const t = readFileSync(CORE_LOG, 'utf8'); let m, c = null; while ((m = re.exec(t))) c = m[1]; return c; };
const nextCode = (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code');
const admin = (method, path, body) => fetch(CORE + path, { method, headers: { 'x-admin-token': ADMIN, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const noise = /GL Driver|GPU stall|Failed to load resource.*(404|net::)|favicon|THREE\.WebGLRenderer: Context|Download the React DevTools|\[Fast Refresh\]|THREE\.WARNING|ReadPixels/i;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function newCtx(tag, [w, h], video = false, session = null, watchConsole = true) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 700 ? (video ? 2 : DSF) : 1.5, isMobile: w < 700, hasTouch: w < 700, ...(video ? { recordVideo: { dir: `${OUT}/video/raw-${tag}`, size: { width: w, height: h } } } : {}) });
  if (session) await ctx.addInitScript((s) => { try { localStorage.setItem('obolo.core.session', s); sessionStorage.setItem('obolo.core', '1'); } catch { /* */ } }, session);
  const page = await ctx.newPage();
  page.on('response', (r) => { if (r.status() >= 400 && !/_next\/|\.(webp|png|glb|json|mp3|ogg|woff2?)(\?|$)/.test(r.url())) console.log(`[${tag}] HTTP ${r.status()} ${r.url().replace(WEB, '').slice(0, 120)}`); });
  page.on('pageerror', (e) => { errors.push(`[${tag}] pageerror ${e.message}`); console.log(`[${tag}] pageerror`, e.message); });
  page.on('console', (m) => { if (watchConsole && m.type() === 'error' && !noise.test(m.text())) { errors.push(`[${tag}] console.error ${m.text().slice(0, 200)}`); console.log(`[${tag}] console.error`, m.text().slice(0, 200)); } });
  return { ctx, page, tag, video };
}
async function closeCtx(c) { const v = c.video ? c.page.video() : null; await c.ctx.close(); try { if (v) renameSync(await v.path(), `${OUT}/video/${c.tag}.webm`); } catch { /* */ } }
const shot = (c, n) => c.page.screenshot({ path: `${OUT}/shots/${c.tag}-${n}.png` });
const hScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || document.body.scrollWidth > window.innerWidth + 1);
const stats = (p) => p.evaluate(() => window.__temple.world.stats());
const hero = (p) => p.evaluate(() => window.__temple.world.hero());

/** sign up a member through the invite link and the real profile flow (animal path when the face flags are off, the photo path with a synthetic cartoon when they are on) */
async function signup(page, email, invite, name) {
  await page.goto(`${WEB}/join/${invite}?core=1&next=/temple`, { waitUntil: 'networkidle', timeout: 240000 }); await hide(page);
  await page.waitForSelector('[data-email]');
  await page.fill('[data-email]', email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email, null)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]'); await page.waitForTimeout(1200);
  if (await page.locator('[data-photo-consent-card]').count()) {
    const sharp = createRequire(process.env.SHARP ?? '/tmp/claude-0/tw/node_modules/.pnpm/sharp@0.35.5_@types+node@22.20.5/node_modules/')('sharp');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#c5dded"/><ellipse cx="300" cy="300" rx="170" ry="200" fill="#f5d3b5" stroke="#5a3a24" stroke-width="5"/><path d="M130 220a170 150 0 0 1 340 0z" fill="#472d1f"/><circle cx="240" cy="290" r="14" fill="#2b1d14"/><circle cx="360" cy="290" r="14" fill="#2b1d14"/><path d="M250 380q50 40 100 0" stroke="#7a3b2e" stroke-width="8" fill="none"/><rect x="170" y="480" width="260" height="300" rx="60" fill="#8fb4d8"/></svg>');
    const buf = await sharp(svg).jpeg({ quality: 88 }).toBuffer();
    await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]');
    await page.setInputFiles('[data-input-camera]', { name: 'synthetic.jpg', mimeType: 'image/jpeg', buffer: buf }); await page.waitForTimeout(700);
    await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=ears]'); await page.waitForTimeout(800);
  }
  await page.click('[data-carousel="どうぶつ"] [data-item="3"]').catch(() => {}); await page.waitForTimeout(900); await page.click('[data-cta=next]'); await page.waitForTimeout(1800);
  await page.click('[data-colour-item=sky]').catch(() => {}); await page.waitForTimeout(700); await page.click('[data-robe=full]').catch(() => {}); await page.waitForTimeout(1000);
  await page.click('[data-cta=next]'); await page.waitForTimeout(1200);
  await page.waitForSelector('[data-cta=create]:not([disabled])', { timeout: 120000 });
  await page.click('[data-cta=create]'); await page.waitForSelector('[data-done]', { timeout: 60000 }); await page.waitForTimeout(800);
}
const templeUp = async (c) => { await c.page.waitForSelector('[data-temple][data-temple-ready="1"]', { timeout: 240000 }); await c.page.waitForFunction(() => !!window.__temple?.world.stats().heroReady, null, { timeout: 120000 }); await hide(c.page); };

// ---- the sampler runs inside the page, one sample per animation frame, input = keys (full deflection) or a held finger at a set distance from the hero ----
const SAMPLER = `(async ({ kind, mode, dur, fingerPx }) => {
  const W = kind === 'moon' ? window.__moon3d.world : window.__temple.world;
  const canvas = document.querySelector(kind === 'moon' ? 'canvas' : '[data-temple-canvas]');
  const pos = () => (kind === 'moon' ? W.state().player : W.hero());
  const H = kind === 'moon' ? 1.257 : 1.257; // hero height in avatar heights (SC.HERO_H_U)
  const p0 = pos(); const g0 = { x: p0.x, z: p0.z };
  const rows = []; let simT = 0, last = performance.now(), t0 = last;
  const fire = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: fingerPx ? 'touch' : 'mouse', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
  const anchor = () => { const p = pos(); const a = W.screenOf(p.x, 0.45, p.z); const r = canvas.getBoundingClientRect(); return { x: a.x + r.left, y: a.y + r.top }; };
  const key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
  if (fingerPx) { const a = anchor(); fire('pointerdown', a.x, a.y - fingerPx); } else { key('keydown', 'ArrowUp'); if (mode === 'run') key('keydown', 'Shift'); }
  await new Promise((res) => {
    const f = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05); last = now; simT += dt;
      if (fingerPx) { const a = anchor(); fire('pointermove', a.x, a.y - fingerPx); }
      const prev = rows[rows.length - 1]; const p = pos(); const gp = prev ? W.screenOf(prev.x, 0, prev.z) : null; const foot = W.screenOf(p.x, 0, p.z), head = W.screenOf(p.x, H, p.z), ref = W.screenOf(g0.x, 0, g0.z);
      rows.push({ gv: prev ? Math.hypot(gp.x - prev.footX, gp.y - prev.footY) / Math.max(1e-3, dt) : 0, wall: (now - t0) / 1000, sim: simT, x: p.x, z: p.z, footY: foot.y, headY: head.y, footX: foot.x, refY: ref.y, refX: ref.x });
      if (simT < dur) requestAnimationFrame(f); else res(null);
    };
    requestAnimationFrame(f);
  });
  if (fingerPx) { const a = anchor(); fire('pointerup', a.x, a.y - fingerPx); } else { key('keyup', 'ArrowUp'); key('keyup', 'Shift'); }
  return rows;
})`;
function analyse(rows, vw, vh) {
  const n = rows.length, r0 = rows[0];
  const at = (t) => rows.reduce((b, r) => (Math.abs(r.sim - t) < Math.abs(b.sim - t) ? r : b), rows[0]);
  const hh = Math.abs(r0.footY - r0.headY); // hero height in px at the start
  const vAt = (t0_, t1_) => { const a = at(t0_), b = at(t1_); return { world: Math.hypot(b.x - a.x, b.z - a.z) / (b.sim - a.sim), refPx: Math.abs(b.refY - a.refY) / (b.sim - a.sim), footPx: Math.abs(b.footY - a.footY) / (b.sim - a.sim) }; };
  const steady = vAt(0.8, 1.5), early = vAt(0, 0.8);
  // time to reach 90 % of the steady world speed
  let t90 = null; for (let i = 1; i < n; i++) { const sp = Math.hypot(rows[i].x - rows[i - 1].x, rows[i].z - rows[i - 1].z) / Math.max(1e-3, rows[i].sim - rows[i - 1].sim); if (sp >= 0.9 * steady.world) { t90 = rows[i].sim; break; } }
  // camera (ground) speed on screen: the fixed ground point's pixel travel, which is what the eye reads as the ground scrolling
  const camPx = 0;
  const gAvg = (a, b) => { const w = rows.filter((r) => r.sim >= a && r.sim <= b); return w.reduce((q, r) => q + r.gv, 0) / Math.max(1, w.length); };
  const series = []; for (let t = 0.25; t <= 2.5; t += 0.25) { const a = at(t - 0.25), b = at(t); if (b.sim > a.sim) series.push([+t.toFixed(2), +(Math.hypot(b.x - a.x, b.z - a.z) / (b.sim - a.sim)).toFixed(2), +gAvg(t - 0.25, t).toFixed(0)]); }
  return { series, frames: n, fps: +(n / rows[n - 1].wall).toFixed(1), heroPx: +hh.toFixed(1), heroPxFrac: +(hh / vh).toFixed(3), worldSpeedHeightsPerSec: +steady.world.toFixed(3), heroLengthsPerSec: +(steady.world / 1.257).toFixed(3), groundPxPerSec_atFeet_0p8to1p5s: +gAvg(0.8, 1.5).toFixed(1), groundVpPerSec: +(gAvg(0.8, 1.5) / vh).toFixed(3), heroScreenPxPerSec: +steady.footPx.toFixed(1), earlyWorldHeroPerSec_0to0p8s: +early.world.toFixed(3), tTo90pct: t90 == null ? null : +t90.toFixed(2), travelHeroes_2s: +Math.hypot(at(2.0).x - r0.x, at(2.0).z - r0.z).toFixed(2) };
}
const MODES = [['walk', 0, 'keys: full walk'], ['run', 0, 'keys + Shift: run'], ['f70', 70, 'finger 70 px from the hero (walk disc)'], ['f150', 150, 'finger 150 px (run)']];
const out = {};
try {
  // ---- the Moon plaza ----
  if (process.env.SKIP_MOON !== '1') { const M = await newCtx('moon', [390, 844], false, null, false); const pg = M.page;
    await pg.goto(`${WEB}/lab/moon3d?hint=0&summon=0&rocket=0&arrive=0&jump=off`, { waitUntil: 'load', timeout: 240000 }); await hide(pg);
    await pg.waitForFunction(() => !!window.__moon3d, null, { timeout: 240000 }); await sleep(9000);
    await pg.screenshot({ path: `${OUT}/moon-start.png` });
    out.moon = {}; const start = await pg.evaluate(() => window.__moon3d.world.state().player);
    for (const [m, fp, label] of MODES) {
      await pg.evaluate(([x, z]) => window.__moon3d.world.teleport(x, z), [start.x, start.z]); await sleep(2500);
      const r = await pg.evaluate(`(${SAMPLER})({kind:'moon',mode:'${m === 'run' ? 'run' : 'walk'}',dur:2.6,fingerPx:${fp}})`);
      out.moon[m] = { label, ...analyse(r, 390, 844) }; console.log('MOON', m, JSON.stringify(out.moon[m]));
      if (m === 'walk') await pg.screenshot({ path: `${OUT}/moon-walking.png` });
    }
    await closeCtx(M); }
  writeFileSync(`${OUT}/speed-${process.env.TAG ?? 'now'}.json`, JSON.stringify(out, null, 1));
  // ---- the temple ----
  let session = process.env.REUSE === '1' ? (() => { try { return readFileSync(`${OUT}/session.txt`, 'utf8'); } catch { return null; } })() : null;
  if (!session) {
    const Z = await newCtx('z0', [390, 844], false, null, false);
    const mint = await admin('POST', '/v1/admin/invites', { count: 1, mana: 88, note: 'speed lab' });
    const invite = mint.json?.codes?.[0] ?? JSON.parse(readFileSync(CORE_LOG, 'utf8').match(/\{"msg":"core dev:local ready".*\}/)?.[0] ?? '{}').inviteCodes?.[0];
    await signup(Z.page, `speed-${Date.now()}@example.com`, typeof invite === 'string' ? invite : invite.code, 'ハル');
    await Z.page.click('[data-cta=start]'); await Z.page.waitForURL('**/temple**', { timeout: 60000 });
    session = await Z.page.evaluate(() => localStorage.getItem('obolo.core.session')); writeFileSync(`${OUT}/session.txt`, session); await closeCtx(Z);
  }
  const AREA = process.env.AREA ?? 'gate';
  const T = await newCtx('temple', [390, 844], false, session); const tp = T.page;
  await tp.goto(`${WEB}/temple?core=1&area=${AREA}`, { waitUntil: 'load', timeout: 240000 }); await templeUp(T);
  await tp.evaluate(() => window.__temple.world.skipIntro()); await sleep(3000);
  await tp.addStyleTag({ content: '[data-temple-exit]{display:none!important}' });
  await shot(T, 'start');
  out.temple = {};
  for (const [m, fp, label] of MODES) {
    await tp.evaluate(() => window.__temple.world.teleport(0, 7)); await sleep(2500);
    const r = await tp.evaluate(`(${SAMPLER})({kind:'temple',mode:'${m === 'run' ? 'run' : 'walk'}',dur:2.6,fingerPx:${fp}})`);
    out.temple[m] = { label, ...analyse(r, 390, 844) }; console.log('TEMPLE', AREA, m, JSON.stringify(out.temple[m]));
    if (m === 'walk') await shot(T, 'walking');
  }
  await closeCtx(T);
  writeFileSync(`${OUT}/speed-${process.env.TAG ?? 'now'}.json`, JSON.stringify(out, null, 1));
  for (const e of errors) console.log('ERR', e);
} catch (e) { console.log('FAIL', e.stack ?? e.message); process.exitCode = 1; }
await browser.close();
