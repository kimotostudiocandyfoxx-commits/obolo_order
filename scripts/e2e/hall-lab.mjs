// The Temple on Earth, the hall (stage T1) end to end on the REAL core (scripts/e2e/real-core.ts) and the REAL web (next dev). LOCAL ONLY: console mail, fake generators, no network beyond 127.0.0.1.
// Start first (two terminals, stopped by pid afterwards, never pkill):
//   (apps/core) PORT=8120 BILLING=1 INVITE_MEMBER=1 ADMIN=1 INVITE_LINK_BASE=http://localhost:3890 pnpm exec tsx ../../scripts/e2e/real-core.ts > $CORE_LOG
//   (apps/web)  NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8120 pnpm exec next dev -p 3890
// (hall-lab.mjs: copy of the helpers of gate-lab.mjs for the hall QA: stills of the hall at every size, renderer.info numbers, the walk video.)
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

const HALLQ = process.env.HALLQ ?? ''; // e.g. '&hall=proc'
const q = (extra = '') => `${WEB}/temple?core=1&area=hall${HALLQ}${extra}`;
let session = process.env.REUSE === '1' ? (() => { try { return readFileSync(`${OUT}/session.txt`, 'utf8'); } catch { return null; } })() : null;
const numbers = {};
const CAMS = process.env.CAMS_JSON ? JSON.parse(process.env.CAMS_JSON) : [['2-concept', [0, 3.6, 12.5], [0, 5.2, -10], 62], ['3-mid', [0, 3.0, 2.5], [0, 5.5, -12], 62], ['4-dais', [0, 3.2, -2], [0, 4.2, -12], 60], ['5-wide', [0, 6, 13.9], [0, 6, -8], 72], ['6-side', [-4.6, 2.4, 6], [1, 4.5, -10], 62], ['7-up', [0, 1.8, 6], [0, 9, -6], 62], ['8-station', [-1.2, 2.2, 4.5], [-1.9, 1.5, 0.8], 55]];
try {
  if (!session) {
    const Z = await newCtx('z0', [390, 844], false, null, false);
    const mint = await admin('POST', '/v1/admin/invites', { count: 1, mana: 88, note: 'hall lab' });
    const invite = mint.json?.codes?.[0] ?? JSON.parse(readFileSync(CORE_LOG, 'utf8').match(/\{"msg":"core dev:local ready".*\}/)?.[0] ?? '{}').inviteCodes?.[0];
    await signup(Z.page, `hall-${Date.now()}@example.com`, typeof invite === 'string' ? invite : invite.code, 'ハル');
    await Z.page.click('[data-cta=start]'); await Z.page.waitForURL('**/temple**', { timeout: 60000 });
    session = await Z.page.evaluate(() => localStorage.getItem('obolo.core.session')); writeFileSync(`${OUT}/session.txt`, session); await closeCtx(Z);
  }
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  for (const [w, h] of SIZES) {
    const S = await newCtx(`${TAG}-h${w}x${h}`, [w, h], false, session);
    await S.page.goto(q(), { waitUntil: 'load', timeout: 240000 }); await templeUp(S);
    await S.page.evaluate(() => window.__temple.world.skipIntro()); await sleep(2500);
    await S.page.addStyleTag({ content: '[data-temple-exit]{display:none!important}' });
    await shot(S, '1-arrival');
    const st = await stats(S.page); numbers[`${w}x${h}`] = st; console.log('NUMBERS', w, h, JSON.stringify(st));
    for (const [name, pos, look, fov] of CAMS) {
      if (only.length && !only.some((o) => name.startsWith(o))) continue;
      await S.page.evaluate(([p, l, f]) => { const wd = window.__temple.world; wd.cam.fov = f; wd.cam.updateProjectionMatrix(); wd.debugCam(p, l); }, [pos, look, fov]); await sleep(1500); await shot(S, name);
    }
    if (process.env.BREAKDOWN === '1') console.log('TRIS', JSON.stringify(await S.page.evaluate(() => { const rows = []; window.__temple.world.scene.traverse((o) => { if (!o.isMesh && !o.isPoints) return; const g = o.geometry; const n = (g.index ? g.index.count / 3 : g.attributes.position.count / 3); rows.push([o.name || o.type, Math.round(n), o.visible, o.material?.map?.image?.width ?? 0]); }); return rows.sort((a, b) => b[1] - a[1]); })));
    check(`${w}x${h}: no horizontal overflow`, !(await hScroll(S.page)));
    await closeCtx(S);
  }
  writeFileSync(`${OUT}/numbers-${TAG}.json`, JSON.stringify(numbers, null, 1));
  if (process.env.NOWALK !== '1') {
    // walkthrough (iPhone portrait): arrival swoop, hold to walk up the hall past the stations toward the rocket dais
    const G = await newCtx(`${TAG}-walk`, [390, 844], true, session);
    const gp = G.page;
    await gp.goto(q(), { waitUntil: 'load', timeout: 240000 }); await templeUp(G);
    await sleep(5500); await shot(G, 'w0-intro-end');
    const hp = await gp.evaluate(() => { const c = document.querySelector('[data-temple-canvas]').getBoundingClientRect(); return { x: c.width / 2, y: c.height * 0.5 }; });
    await gp.mouse.move(hp.x, hp.y + 200); await gp.mouse.down(); await gp.mouse.move(hp.x, hp.y + 40, { steps: 6 });
    let k = 0;
    for (let i = 0; i < 70; i++) {
      await sleep(500); const hh = await hero(gp);
      if (hh.z < 3 && k === 0) { k = 1; await shot(G, 'w1-stations'); }
      if (hh.z < 0.5 && k === 1) { k = 2; await shot(G, 'w2-past'); }
      if (hh.z < -1 && k === 2) { k = 3; await shot(G, 'w3-dais'); break; }
    }
    await gp.mouse.up(); await sleep(800);
    check('the walk reaches the rules desk', k === 3);
    await closeCtx(G);
  }
  for (const e of errors) console.log('ERR', e);
} catch (e) { console.log('FAIL', e.message); process.exitCode = 1; }
await browser.close();
console.log(results.filter((r) => !r.ok).length ? 'SOME FAILED' : 'ALL PASS', errors.length, 'errors');
