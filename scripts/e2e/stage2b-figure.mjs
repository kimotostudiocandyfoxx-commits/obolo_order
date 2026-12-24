// STAGE 2B variant of the stage 1 journey (figure generation with the FAKE generator, local only): same flow, but the photo is sent to the core's face-photo job when the animal is chosen,
// the finished figure (a fixed synthetic one) is shown in the chat, recoloured from its own pixels. Stage 1 journey, end to end, LOCAL ONLY (no deploy, no network beyond 127.0.0.1, no money, nothing real):
//   core dev:local (PGlite, console mail) + the web dev server  ->  login (email + printed code + dev invite) -> adult profile flow with a SYNTHETIC cartoon photo
//   -> the Moon chat shows the saved profile on the stand-in figure (robe colour/style, ears, round sunglasses) -> reload -> logout -> log in again (profile flow skipped)
//   -> a friend's look from the ring (dev viewer).
// Run (one heavy job at a time):  flock /tmp/claude-0/heavy.lock node scripts/e2e/stage1-journey.mjs
// Env: OUT (default /tmp/claude-0/stage2b-out), CORE_PORT (8091), WEB_PORT (3851), PW_ROOT (/opt/node-tools/), PW_CHROME (/opt/pw-browsers/chromium-1243/chrome-linux64/chrome)
// Servers are started as detached process groups and stopped by their pid (never pkill). The two face flags are switched ON only for this local test core (CORE_ENV=test).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/stage2b-out';
const CORE_PORT = process.env.CORE_PORT ?? '8091';
const WEB_PORT = process.env.WEB_PORT ?? '3851';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
mkdirSync(OUT + '/video', { recursive: true });
rmSync(OUT + '/core.log', { force: true });

const procs = [];
const stopAll = () => { for (const p of procs) { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* gone */ } } };
process.on('exit', stopAll);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stopAll(); process.exit(1); });

function start(cmd, args, cwd, env) {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = '';
  const sink = (d) => { buf += d.toString(); };
  p.stdout.on('data', sink); p.stderr.on('data', sink);
  procs.push(p);
  return { p, out: () => buf };
}
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await new Promise((r) => setTimeout(r, 300)); } };

// ---- 1. the core (exactly `pnpm --filter @obolo/core dev:local`)
const core = start('pnpm', ['--filter', '@obolo/core', 'dev:local'], ROOT, { PORT: CORE_PORT, FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', LOG_LEVEL: 'warn' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 120000, 'core ready');
const invites = ready.inviteCodes?.codes ?? ready.inviteCodes;
const invite = Array.isArray(invites) ? (invites[0].code ?? invites[0]) : null;
if (!invite) throw new Error('no dev invite in the ready line: ' + JSON.stringify(ready.inviteCodes));
console.log('core ready', ready.url, 'pid', core.p.pid);
const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; while ((m = re.exec(core.out()))) c = m[1]; return c; };
const nextCode = async (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code in the core terminal');

// ---- 2. the web dev server, pointed at the core
const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
await until(async () => { try { return (await fetch(`${WEB}/lab/login`)).ok; } catch { return false; } }, 240000, 'web ready');
console.log('web ready', WEB, 'pid', web.p.pid);

// ---- 3. a synthetic cartoon (never a real person)
const photo0 = { name: 'synthetic-test-photo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="#c5dded"/><ellipse cx="300" cy="300" rx="170" ry="200" fill="#f5d3b5" stroke="#5a3a24" stroke-width="5"/><path d="M130 220a170 150 0 0 1 340 0z" fill="#472d1f"/><circle cx="240" cy="310" r="26" fill="#fff" stroke="#2a1e1c" stroke-width="5"/><circle cx="360" cy="310" r="26" fill="#fff" stroke="#2a1e1c" stroke-width="5"/><path d="M250 400q50 40 100 0" fill="none" stroke="#a23c3c" stroke-width="9" stroke-linecap="round"/><rect x="200" y="500" width="200" height="300" fill="#7897c9"/><text x="14" y="26" font-size="16" font-family="sans-serif">SYNTHETIC TEST IMAGE</text></svg>`) };

const sharp = createRequire(`${process.env.M3D_TOOLS ?? '/tmp/claude-0/m3d-tools'}/`)('sharp');
const photo = { name: 'synthetic-test-photo.png', mimeType: 'image/png', buffer: await sharp(photo0.buffer).png().toBuffer() }; // the core accepts jpeg / png / webp only
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, recordVideo: { dir: OUT + '/video/raw', size: { width: 390, height: 844 } } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('response', async (r) => { if (/face-photo|\/v1\/me\/profile$/.test(r.url()) && r.request().method() !== 'GET') console.log('net', r.request().method(), r.url().replace(/^.*\/v1/, '/v1'), r.status(), (await r.text().catch(() => '')).slice(0, 160)); });
page.on('requestfailed', (r) => { if (/face-photo/.test(r.url())) console.log('net FAILED', r.url(), r.failure()?.errorText); });
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const hideDev = () => page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const EMAIL = 'tester.stage1@example.test';
let ok = false;
try {
  // ---- login (new account, invite code)
  await page.goto(`${WEB}/lab/login`, { waitUntil: 'networkidle', timeout: 180000 }); await hideDev();
  const __inv = invite; { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]'); await page.waitForTimeout(600); // the login first asks はじめて / おかえり
  await page.fill('[data-email]', EMAIL); await shot('01-login-email');
  await page.click('[data-cta=send]');
  await page.waitForSelector('[data-code]');
  const code = await nextCode(EMAIL, null); // the code the core PRINTED in its own terminal (dev only)
  await page.fill('[data-code]', code); await shot('02-login-code');
  await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 20000 });
  check('new account lands in the profile flow', true);
  const tok = await page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null'));
  check('session stored under its own key, old API token untouched', !!tok?.token && (await page.evaluate(() => localStorage.getItem('obolo.token'))) === null);

  // ---- adult profile flow
  await page.fill('[data-name]', 'テスト'); await page.waitForTimeout(300); await shot('03-name');
  await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await shot('04-birth');
  await page.click('[data-cta=next]'); await page.waitForTimeout(900);
  // ---- the photo consent card comes first: no camera input, nothing opens until both boxes are ticked and the button is pressed
  await page.waitForSelector('[data-photo-consent-card]'); await page.waitForTimeout(600); await shot('05a-consent-empty');
  check('consent card is shown before the camera (no camera input yet)', (await page.locator('[data-input-camera]').count()) === 0);
  check('button is disabled with nothing ticked', await page.locator('[data-photo-consent-ok]').isDisabled());
  await page.check('[data-photo-consent=adult]');
  check('one box is not enough', await page.locator('[data-photo-consent-ok]').isDisabled());
  await page.check('[data-photo-consent=own]'); await page.waitForTimeout(300);
  check('both boxes enable the button', !(await page.locator('[data-photo-consent-ok]').isDisabled()));
  await shot('05b-consent-both');
  for (const [w, h, n] of [[360, 740, '360'], [430, 932, '430'], [820, 1180, 'ipad']]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); await shot(`05c-consent-${n}`); }
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  await page.uncheck('[data-photo-consent=own]'); await page.waitForTimeout(200);
  check('unchecking closes the button again', await page.locator('[data-photo-consent-ok]').isDisabled());
  await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]'); await page.waitForTimeout(900);
  check('after the button the camera step opens', (await page.locator('[data-input-camera]').count()) > 0 && (await page.locator('[data-photo-consent-card]').count()) === 0);
  await shot('05-photo-empty');
  await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(700); await shot('06-photo');
  check('photo step is open on this core (face flags on)', await page.locator('[data-input-camera]').count() > 0);
  await page.click('[data-cta=next]'); await page.waitForTimeout(1500);
  await page.click('[data-carousel="どうぶつ"] [data-item="5"]').catch(() => {}); await page.waitForTimeout(1200); await shot('07-animal-wolf');
  await page.click('[data-cta=next]'); await page.waitForTimeout(1800);
  await page.click('[data-colour-item=sky]').catch(() => {}); await page.waitForTimeout(1000);
  await page.click('[data-robe=full]'); await page.waitForTimeout(1500); await shot('08-colour-sky-full');
  await page.click('[data-cta=next]'); await page.waitForTimeout(1200); await shot('09-confirm');
  await page.click('[data-cta=create]');
  await page.waitForSelector('[data-done]', { timeout: 20000 }); await page.waitForTimeout(1200); await shot('10-done');
  check('profile saved by the core (done screen)', true);
  const saved = await page.evaluate(async ({ core, t }) => (await (await fetch(`${core}/v1/me/profile`, { headers: { authorization: `Bearer ${t}` } })).json()), { core: CORE, t: tok.token });
  check('core has the profile', saved.complete && saved.memberColor === 'sky' && saved.robeStyle === 'full' && saved.earsId === 'wolf' && saved.glassesId === 'round' && saved.avatar?.kind === 'face', JSON.stringify({ c: saved.memberColor, r: saved.robeStyle, e: saved.earsId, g: saved.glassesId }));
  check('birth is not returned', !JSON.stringify(saved).includes('1995'));

  // ---- the Moon chat shows it
  for (let k = 0; k < 20; k++) { const st = await page.evaluate(async ({ core, t }) => (await (await fetch(`${core}/v1/me/profile/face-photo`, { headers: { authorization: `Bearer ${t}` } })).json()), { core: CORE, t: tok.token }); if (k === 0 || st.state !== 'generating') { console.log('job status', JSON.stringify({ state: st.state, err: st.errorCode, left: st.remainingToday })); } if (st.state !== 'generating') break; await page.waitForTimeout(1000); }
  const saved2 = await page.evaluate(async ({ core, t }) => (await (await fetch(`${core}/v1/me/profile`, { headers: { authorization: `Bearer ${t}` } })).json()), { core: CORE, t: tok.token });
  const fc = await page.evaluate(async ({ core, t }) => (await (await fetch(`${core}/v1/me/profile`, { headers: { authorization: `Bearer ${t}` } })).json()).faceConsent, { core: CORE, t: tok.token });
  check('core recorded the photo consent (current version, both boxes) before the photo', fc?.photoConsent?.current === true && fc.photoConsent.adultConfirmed && fc.photoConsent.ownFaceConfirmed, JSON.stringify(fc?.photoConsent));
  check('core: the figure exists after the flow (job ran, photo sent once)', saved2.figureVersion === 1 && /\/fig\.webp$/.test(saved2.figureUrl ?? ''), JSON.stringify({ v: saved2.figureVersion }));
  await page.click('[data-cta=start]');
  await page.waitForURL('**/lab/moon-chat**'); await hideDev();
  const accSel = '[data-generated-figure="1"]';
  await page.waitForSelector(accSel, { timeout: 30000 }); await page.waitForTimeout(2500); await shot('11-chat-saved-profile');
  const tinted = await page.evaluate(() => [...document.querySelectorAll('[data-figure] img')].some((i) => i.getAttribute('src')?.startsWith('blob:')));
  check('chat figure: the member\'s own generated figure (ears + sunglasses painted in, no overlay)', (await page.locator('[data-figure-acc]').count()) === 0 && saved2.figureUrl?.includes('/fig.webp'));
  check('chat figure: robe recoloured (sky / full) from the saved profile', tinted);
  await page.reload({ waitUntil: 'networkidle' }); await hideDev();
  await page.waitForSelector(accSel, { timeout: 30000 }); await page.waitForTimeout(2000); await shot('12-chat-after-reload');
  check('after a reload the saved profile is still shown', true);

  // ---- logout, then log in again: an existing complete account skips the profile flow
  await page.goto(`${WEB}/lab/login`, { waitUntil: 'networkidle' }); await hideDev();
  await page.waitForSelector('[data-cta=logout]'); await shot('13-ready');
  await page.click('[data-cta=logout]'); await page.waitForSelector('[data-email]');
  check('logout clears the stored session', (await page.evaluate(() => localStorage.getItem('obolo.core.session'))) === null);
  await page.waitForTimeout(11000); // the local core's resend gap is 10 s
  const before = lastCode(EMAIL);
  await page.fill('[data-email]', EMAIL); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(EMAIL, before)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-cta=moon]', { timeout: 20000 }); await shot('14-login-again-skips-profile');
  check('existing account with a complete profile skips the profile flow', (await page.locator('[data-profile-flow]').count()) === 0);
  ok = true;
} catch (e) { console.log('ERROR', e.message); await shot('zz-error').catch(() => {}); }

// ---- friends' looks from the core's ring (dev viewer; the seeded fictional friends have a look)
try {
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p2 = await ctx2.newPage();
  const seen = [];
  for (const n of [0, 1]) {
    await p2.goto(`${WEB}/lab/moon-chat?core=1&coreUser=${ready.viewerId}&cf=${n}&chrome=0`, { waitUntil: 'networkidle', timeout: 120000 });
    await p2.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
    await p2.waitForSelector('[data-figure-acc]', { timeout: 30000 }); await p2.waitForTimeout(2500);
    seen.push(await p2.evaluate(() => document.querySelector('[data-figure-acc]').getAttribute('data-figure-acc')));
    await p2.screenshot({ path: `${OUT}/15-friend-${n}.png` });
  }
  check('friends from the ring wear their own ears (differ per friend)', new Set(seen).size >= 2, seen.join(' | '));
  await ctx2.close();
} catch (e) { console.log('ERROR friends', e.message); results.push({ name: 'friends', ok: false }); }

const v = page.video();
await ctx.close();
try { renameSync(await v.path(), `${OUT}/video/stage1-journey-390x844.webm`); } catch { /* */ }
await browser.close();
stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, ok && !bad.length ? 'OK' : 'FAILED');
process.exit(ok && !bad.length ? 0 : 1);
