// NO-PHOTO journey (production-like: the core's face photo / figure job are CLOSED). Variant of stage1-journey.mjs, same boilerplate. Stage 1 journey, end to end, LOCAL ONLY (no deploy, no network beyond 127.0.0.1, no money, nothing real):
//   core dev:local (PGlite, console mail) + the web dev server  ->  login (email + printed code + dev invite) -> adult profile flow with a SYNTHETIC cartoon photo
//   -> the Moon chat shows the saved profile on the stand-in figure (robe colour/style, ears, round sunglasses) -> reload -> logout -> log in again (profile flow skipped)
//   -> a friend's look from the ring (dev viewer).
// Run (one heavy job at a time):  flock /tmp/claude-0/heavy.lock node scripts/e2e/stage1-journey.mjs
// Env: OUT (default /tmp/claude-0/stage1-out), CORE_PORT (8091), WEB_PORT (3851), PW_ROOT (/opt/node-tools/), PW_CHROME (/opt/pw-browsers/chromium-1243/chrome-linux64/chrome)
// Servers are started as detached process groups and stopped by their pid (never pkill). The two face flags are switched ON only for this local test core (CORE_ENV=test).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MODE = process.env.MODE ?? 'animal'; // animal | mask
const OUT = process.env.OUT ?? `/tmp/claude-0/stage1-nophoto-${MODE}`;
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
const core = start('pnpm', ['--filter', '@obolo/core', 'dev:local'], ROOT, { PORT: CORE_PORT, FACE_PHOTO_ENABLED: process.env.FACE_PHOTO_ENABLED ?? 'false', LEGAL_GATE_L1_L12_PASSED: process.env.FACE_PHOTO_ENABLED ?? 'false', FACE_FIGURE_ENABLED: 'false', LOG_LEVEL: 'warn' });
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


const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, recordVideo: { dir: OUT + '/video/raw', size: { width: 390, height: 844 } } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const hideDev = () => page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const EMAIL = 'tester.nophoto@example.test';
let ok = false;
try {
  await page.goto(`${WEB}/lab/login`, { waitUntil: 'networkidle', timeout: 180000 }); await hideDev();
  const __inv = invite; { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]');
  await page.fill('[data-email]', EMAIL); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(EMAIL, null)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 20000 });
  await page.fill('[data-name]', 'テスト'); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]'); await page.waitForTimeout(900);
  check('no photo consent card and no camera on this core', (await page.locator('[data-photo-consent-card]').count()) === 0 && (await page.locator('[data-input-camera]').count()) === 0);
  await shot('01-face-step');
  if (MODE === 'mask') { await page.click('[data-mode=mask]'); await page.waitForTimeout(800); await page.click('[data-carousel="おめん"] [data-item="2"]').catch(() => {}); }
  else { await page.waitForTimeout(500); await page.click('[data-carousel="どうぶつ"] [data-item="3"]').catch(() => {}); }
  await page.waitForTimeout(1000); await shot('02-pick');
  await page.click('[data-cta=next]'); await page.waitForTimeout(1800);
  await page.click('[data-colour-item=fuji]').catch(() => {}); await page.waitForTimeout(800); await page.click('[data-robe=full]'); await page.waitForTimeout(1200); await shot('03-colour');
  await page.click('[data-cta=next]'); await page.waitForTimeout(1200); await shot('04-confirm');
  check('confirm button is enabled at once (nothing waits for a figure)', await page.locator('[data-cta=create]').isEnabled());
  await page.click('[data-cta=create]', { timeout: 8000 });
  await page.waitForSelector('[data-done]', { timeout: 20000 }); await page.waitForTimeout(1000); await shot('05-done');
  const tok = await page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null'));
  const saved = await page.evaluate(async ({ core, t }) => (await (await fetch(`${core}/v1/me/profile`, { headers: { authorization: `Bearer ${t}` } })).json()), { core: CORE, t: tok.token });
  check('core saved the profile (no face, no ears)', saved.complete && saved.memberColor === 'fuji' && saved.robeStyle === 'full' && saved.avatar?.kind === (MODE === 'mask' ? 'fullmask' : 'animal') && saved.earsId === null && saved.figureUrl == null, JSON.stringify(saved.avatar));
  await page.click('[data-cta=start]'); await page.waitForURL('**/lab/moon-chat**', { timeout: 20000 }); await hideDev();
  await page.waitForSelector('[data-figure] img', { timeout: 30000 }); await page.waitForTimeout(3500); await shot('06-chat');
  check('done leads to the Moon chat', page.url().includes('/lab/moon-chat'));
  const tinted = await page.evaluate(() => [...document.querySelectorAll('[data-figure] img')].some((i) => i.getAttribute('src') && !i.getAttribute('src').startsWith('/lab/')));
  check('chat: own robe recoloured from the saved colour', tinted);
  ok = true;
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); await shot('zz-error').catch(() => {}); }
const v = page.video();
await ctx.close();
try { renameSync(await v.path(), `${OUT}/video/nophoto-${MODE}-390x844.webm`); } catch { /* */ }
await browser.close();
stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, ok && !bad.length ? 'OK' : 'FAILED');
process.exit(ok && !bad.length ? 0 : 1);
