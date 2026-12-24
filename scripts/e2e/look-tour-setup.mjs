// Look tour, step 1 (LOCAL ONLY): three accounts through the REAL login + profile flow on a running real core (scripts/e2e/real-core.ts, HEAD3D=1) and real web, then made friends by friend codes.
//   A アキ: photo, wolf ears, sky / whitish, generated figure + 3D head (fake head job with a real test head file)
//   C ミオ: photo, other ears, fuji / whitish, generated figure, head job FAILED (figure only)
//   B ビー: NO photo, animal avatar, sakura / full
// Writes OUT/sessions.json. Env: CORE_URL (http://127.0.0.1:8101), WEB_URL (http://localhost:3871), OUT, CORE_LOG (the core's stdout file, for the console mail codes), INVITES (comma list).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const CORE = process.env.CORE_URL ?? 'http://127.0.0.1:8101';
const WEB = process.env.WEB_URL ?? 'http://localhost:3871';
const OUT = process.env.OUT ?? '/tmp/claude-0/lt-out';
const CORE_LOG = process.env.CORE_LOG ?? '/tmp/claude-0/lt-core.log';
mkdirSync(OUT + '/shots', { recursive: true });
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS ?? '/tmp/claude-0/m3d-tools'}/`)('sharp');
const log = () => readFileSync(CORE_LOG, 'utf8');
const invites = (process.env.INVITES ?? JSON.parse(log().match(/\{"msg":"core dev:local ready".*\}/)[0]).inviteCodes.join(',')).split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await sleep(250); } };
const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; const t = log(); while ((m = re.exec(t))) c = m[1]; return c; };
const nextCode = (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code');
const post = async (p, b, t, m = 'POST') => { const r = await fetch(CORE + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => null) }; };
const get = async (p, t) => (await (await fetch(CORE + p, { headers: { authorization: `Bearer ${t}` } })).json());

const svg = (skin, hair, bg) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="${bg}"/><ellipse cx="300" cy="300" rx="170" ry="200" fill="${skin}" stroke="#5a3a24" stroke-width="5"/><path d="M130 220a170 150 0 0 1 340 0z" fill="${hair}"/><circle cx="240" cy="310" r="26" fill="#fff" stroke="#2a1e1c" stroke-width="5"/><circle cx="360" cy="310" r="26" fill="#fff" stroke="#2a1e1c" stroke-width="5"/><path d="M250 400q50 40 100 0" fill="none" stroke="#a23c3c" stroke-width="9" stroke-linecap="round"/><rect x="200" y="500" width="200" height="300" fill="#7897c9"/><text x="14" y="26" font-size="16">SYNTHETIC TEST IMAGE</text></svg>`);
const photoOf = async (name, skin, hair, bg) => ({ name, mimeType: 'image/jpeg', buffer: await sharp(svg(skin, hair, bg)).jpeg({ quality: 88 }).toBuffer() });

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const results = []; const check = (n, ok, x = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', n, x); };

async function make({ key, email, name, invite, photo, animalMode, item, colour, robe, year = '1995' }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.on('pageerror', (e) => console.log(`[${key}] pageerror`, e.message));
  const shot = (n) => page.screenshot({ path: `${OUT}/shots/setup-${key}-${n}.png` });
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle', timeout: 180000 }); await hide(page);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.reload({ waitUntil: 'networkidle' }); await hide(page);
  const __inv = invite; { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]'); await page.waitForTimeout(400);
  await page.fill('[data-email]', email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email, null)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', year); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]'); await page.waitForTimeout(900);
  if (!animalMode) {
    await page.waitForSelector('[data-photo-consent-card]'); await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]');
    await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(800);
    await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=ears]'); await page.waitForTimeout(900);
    await page.click(`[data-carousel="どうぶつ"] [data-item="${item}"]`).catch(() => {}); await page.waitForTimeout(700);
    await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=colour]');
    await page.waitForSelector('[data-cta=next]:not([disabled])', { timeout: 60000 });
  } else {
    await page.click('[data-mode=animal]'); await page.waitForTimeout(700);
    await page.click(`[data-carousel="どうぶつ"] [data-item="${item}"]`).catch(() => {}); await page.waitForTimeout(700);
    await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=colour]');
  }
  await page.waitForTimeout(1200);
  await page.click(`[data-colour-item=${colour}]`, { force: true }).catch(() => {}); await page.waitForTimeout(700);
  await page.click(`[data-robe=${robe}]`).catch(() => {}); await page.waitForTimeout(900);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-cta=create]'); await page.waitForTimeout(800); await shot('confirm');
  await page.click('[data-cta=create]'); await page.waitForSelector('[data-done]', { timeout: 30000 }); await page.waitForTimeout(1800); await shot('done');
  const sess = await page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session')));
  await ctx.close();
  return { key, email, name, ...sess };
}

const A = await make({ key: 'A', email: 'look.a@example.test', name: 'アキ', invite: invites[0], photo: await photoOf('a.jpg', '#f5d3b5', '#472d1f', '#c5dded'), item: 5, colour: 'sky', robe: 'whitish' });
const pa = await until(async () => { const p = await get('/v1/me/profile/head3d', A.token); return p.state === 'ready' || p.state === 'failed' ? p : null; }, 60000, 'A head job settled');
check('A: 3D head ready', pa.state === 'ready', pa.state);
await fetch(CORE + '/dev-ctl/fail-head?n=2', { method: 'POST' }); // the next 3D-head job (C's) fails: figure only
const C = await make({ key: 'C', email: 'look.c@example.test', name: 'ミオ', invite: invites[1], photo: await photoOf('c.jpg', '#c68a62', '#1c1410', '#e6d9c8'), item: 2, colour: 'fuji', robe: 'whitish' });
const B = await make({ key: 'B', email: 'look.b@example.test', name: 'ビー', invite: invites[2], animalMode: true, year: '2009', item: 3, colour: 'sakura', robe: 'full' });
const pc = await until(async () => { const p = await get('/v1/me/profile/head3d', C.token); return p.state === 'ready' || p.state === 'failed' ? p : null; }, 60000, 'C head job settled');
check('C: figure, head job failed (figure only)', pc.state === 'failed', pc.state);
const pb = await get('/v1/me/profile', B.token);
check('B: animal avatar, no figure, sakura / full', pb.avatar?.kind === 'animal' && !pb.figureUrl && pb.memberColor === 'sakura' && pb.robeStyle === 'full', JSON.stringify({ a: pb.avatar, c: pb.memberColor, r: pb.robeStyle }));
const pa2 = await get('/v1/me/profile', A.token);
const pcFull = await get('/v1/me/profile', C.token);
check('C: has a generated figure', !!pcFull.figureUrl);
check('A: face avatar, wolf-ish ears, sky / whitish, figure + head', pa2.avatar?.kind === 'face' && pa2.memberColor === 'sky' && pa2.robeStyle === 'whitish' && !!pa2.figureUrl && pa2.head3d?.state === 'ready', JSON.stringify({ e: pa2.earsId, g: pa2.glassesId, c: pa2.memberColor, r: pa2.robeStyle }));
// friends: everybody with everybody (friend codes)
const codeOf = async (S) => (await post('/v1/me/friend-code', {}, S.token)).j.code.replace(/[^0-9A-Za-z]/g, '');
for (const [x, y] of [[A, B], [A, C], [B, C]]) { const r = await post('/v1/friends/redeem', { code: await codeOf(x) }, y.token); check(`${x.name} - ${y.name} are ダチ`, r.s === 200, String(r.s)); }
writeFileSync(OUT + '/sessions.json', JSON.stringify({ A: { ...A, profile: pa2 }, B: { ...B, profile: pb }, C: { ...C, profile: pcFull } }, null, 1));
await browser.close();
console.log(results.every(Boolean) ? 'SETUP OK' : 'SETUP HAS FAILURES');
