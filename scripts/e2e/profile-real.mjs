// REAL core (scripts/e2e/real-core.ts: fake figure generator, console mail, PGlite) + REAL web (next dev), adult face-profile flow, LOCAL ONLY (no network beyond 127.0.0.1, no paid call).
// Scenarios: 1 success | 2 failure then もういちど = NEW job | 3 reload during generation resumes | 4 profile saved + job FAILED + log in again (おかえり path) -> back into profile at the photo | 5 photo bytes reach the generator intact (raw + multipart)
// Run: flock /tmp/claude-0/heavy.lock node scripts/e2e/profile-real.mjs     Env: OUT, CORE_PORT (8091), WEB_PORT (3861), ONLY=1,2 ...
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/e2ecore-out';
const CORE_PORT = process.env.CORE_PORT ?? '8091';
const WEB_PORT = process.env.WEB_PORT ?? '3861';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;
const ONLY = (process.env.ONLY ?? '1,2,3,4,5').split(',');
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS ?? '/tmp/claude-0/m3d-tools'}/`)('sharp');
mkdirSync(OUT + '/video', { recursive: true }); mkdirSync(OUT + '/shots', { recursive: true });

const procs = [];
import { writeFileSync } from 'node:fs';
const stopAll = () => { try { writeFileSync(OUT + '/web.log', web?.out() ?? ''); writeFileSync(OUT + '/core.log', core?.out() ?? ''); } catch { /* */ } for (const p of procs) { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* gone */ } } };
process.on('exit', stopAll);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stopAll(); process.exit(1); });
function start(cmd, args, cwd, env) {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = ''; const sink = (d) => { buf += d.toString(); };
  p.stdout.on('data', sink); p.stderr.on('data', sink); procs.push(p);
  return { p, out: () => buf };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await sleep(250); } };

const core = start('pnpm', ['exec', 'tsx', '../../scripts/e2e/real-core.ts'], `${ROOT}/apps/core`, { PORT: CORE_PORT, FIGURE_FAKE_DELAY_MS: process.env.GEN_MS ?? '9000' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 120000, 'core ready');
const invites = [...ready.inviteCodes];
console.log('core ready', ready.url, 'pid', core.p.pid);
const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', ...(process.env.WEB_WEBPACK ? ['--webpack'] : []), '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
await until(async () => { try { return (await fetch(`${WEB}/lab/login`)).ok; } catch { return false; } }, 300000, 'web ready');
console.log('web ready', WEB, 'pid', web.p.pid);

const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; while ((m = re.exec(core.out()))) c = m[1]; return c; };
const nextCode = (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code');
const ctl = (path, method = 'GET') => fetch(CORE + path, { method }).then((r) => r.json());

// a synthetic cartoon, as a real JPEG (never a real person)
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#c5dded"/><ellipse cx="300" cy="300" rx="170" ry="200" fill="#f5d3b5" stroke="#5a3a24" stroke-width="5"/><path d="M130 220a170 150 0 0 1 340 0z" fill="#472d1f"/><circle cx="240" cy="310" r="26" fill="#fff" stroke="#2a1e1c" stroke-width="5"/><circle cx="360" cy="310" r="26" fill="#fff" stroke="#2a1e1c" stroke-width="5"/><path d="M250 400q50 40 100 0" fill="none" stroke="#a23c3c" stroke-width="9" stroke-linecap="round"/><rect x="200" y="500" width="200" height="300" fill="#7897c9"/><text x="14" y="26" font-size="16">SYNTHETIC TEST IMAGE</text></svg>`);
const jpegBuf = await sharp(svg).jpeg({ quality: 88 }).toBuffer();
const photo = { name: 'synthetic.jpg', mimeType: 'image/jpeg', buffer: jpegBuf };

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };

async function newCtx(tag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, recordVideo: { dir: `${OUT}/video/raw-${tag}`, size: { width: 390, height: 844 } } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${tag}] pageerror`, e.message));
  return { ctx, page, tag };
}
async function closeCtx(c) { const v = c.page.video(); await c.ctx.close(); try { renameSync(await v.path(), `${OUT}/video/${c.tag}-390x844.webm`); } catch { /* */ } }
const mk = (c) => ({
  shot: (n) => c.page.screenshot({ path: `${OUT}/shots/${c.tag}-${n}.png` }),
  hide: () => c.page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}),
});

async function loginNew(c, email) {
  const { page } = c; const m = mk(c);
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle', timeout: 180000 }); await m.hide();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' }); await m.hide();
  const __inv = invites.shift(); { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]'); await page.waitForTimeout(500);
  await page.fill('[data-email]', email);
  await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email, null)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 20000 });
}
async function loginBack(c, email) {
  const { page } = c; const m = mk(c);
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle', timeout: 120000 }); await m.hide();
  await page.waitForSelector('[data-email]'); await page.waitForTimeout(400);
  const before = lastCode(email);
  await page.fill('[data-email]', email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email, before)); await page.click('[data-cta=verify]');
}
/** name > birth > consent > photo > animal; stops right after the animal is confirmed (the job starts there) */
async function toAnimalDone(c, name) {
  const { page } = c; const m = mk(c);
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]');
  await page.waitForSelector('[data-photo-consent-card]'); await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]');
  await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(700); await m.shot('03-photo');
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=ears]'); await page.waitForTimeout(800);
  await page.click('[data-carousel="どうぶつ"] [data-item="6"]').catch(() => {}); await page.waitForTimeout(600); await m.shot('04-animal'); // 6 = deer (dog cat bear rabbit sheep wolf deer tiger)
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=colour]');
}
const tokenOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null')?.token);
const api = (page, path, tok) => page.evaluate(async ({ core, p, t }) => (await fetch(core + p, { headers: { authorization: `Bearer ${t}` } })).json(), { core: CORE, p: path, t: tok });
const phase = (page) => page.locator('[data-profile-flow]').getAttribute('data-figure-phase');
async function sizes(c, n) { const { page } = c; const m = mk(c); for (const [w, h, s] of [[360, 740, '360'], [430, 932, '430'], [820, 1180, 'ipad']]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(450); await m.shot(`${n}-${s}`); } await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); }
async function finishColourToDone(c, tag) {
  const { page } = c; const m = mk(c);
  await page.waitForSelector('[data-cta=next]:not([disabled])', { timeout: 40000 }); await page.waitForTimeout(1500); await m.shot(`${tag}-ready-colour`);
  const ids = await page.locator('[data-colour-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-colour-item')));
  await page.locator('[data-colour-item]').nth(2).click({ force: true }).catch(() => {}); await page.waitForTimeout(700); c.picked = await page.locator('[data-colour-item][data-on="1"]').first().getAttribute('data-colour-item').catch(() => null); console.log('colour ids', ids.join(','), 'picked', c.picked);
  await page.click('[data-robe=full]').catch(() => {}); await page.waitForTimeout(800);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-cta=create]'); await page.waitForTimeout(800); await m.shot(`${tag}-confirm`);
  await page.click('[data-cta=create]'); await page.waitForSelector('[data-done]', { timeout: 20000 }); await page.waitForTimeout(1500); await m.shot(`${tag}-done`);
  const fig = await page.evaluate(() => [...document.querySelectorAll('[data-done] img, img')].some((i) => /fig\.webp|blob:/.test(i.getAttribute('src') ?? '') && i.naturalWidth > 0));
  check(`${tag}: the done screen shows the generated figure (loaded image)`, fig);
}

const run = async (id, title, fn) => {
  if (!ONLY.includes(String(id))) return;
  console.log(`\n=== scenario ${id}: ${title}`);
  try { await fn(); } catch (e) { check(`scenario ${id} crashed: ${e.message.split('\n')[0]}`, false); }
};

await run(1, 'normal success', async () => {
  const c = await newCtx('s1-success'); const m = mk(c); const { page } = c; const E = 'e2e.s1@example.test';
  const seen0 = (await ctl('/dev-ctl/photos')).seen.length;
  await loginNew(c, E); check('1: new account lands in the profile flow', true); await m.shot('01-profile-start');
  await toAnimalDone(c, 'ゆうき');
  await page.waitForSelector('[data-shell-stage=generating]', { timeout: 10000 }); await page.waitForTimeout(1200); await m.shot('05-waiting');
  check('1: waiting screen, nothing pressable', (await phase(page)) === 'pending' && (await page.locator('[data-retry],[data-cta=next],[data-back]').count()) === 0);
  await sizes(c, '05-waiting');
  await finishColourToDone(c, '06');
  const tok = await tokenOf(page); const prof = await api(page, '/v1/me/profile', tok);
  check('1: profile saved with figure', prof.complete && prof.memberColor === c.picked && c.picked !== 'wakaba' && prof.figureVersion === 1 && /fig\.webp$/.test(prof.figureUrl ?? ''), JSON.stringify({ c: prof.memberColor, v: prof.figureVersion }));
  const seen = (await ctl('/dev-ctl/photos')).seen.slice(seen0);
  check('1: exactly one generator job', seen.length === 1, String(seen.length));
  check('1: the member picked the deer ears and the generator got deer', seen[0]?.earsId === 'deer', String(seen[0]?.earsId));
  check('1: photo reached the generator intact (jpeg header ffd8ff, not zeroed)', seen[0]?.head.startsWith('ffd8ff') && seen[0].len > 2000 && !seen[0].allZero, JSON.stringify(seen[0]));
  await page.click('[data-cta=start]'); await page.waitForURL('**/lab/moon-chat**'); await m.hide();
  await page.waitForTimeout(6000); await m.shot('07-chat');
  check('1: 「つきへいく」 leaves the profile for the Moon chat (a new account has no friends yet: the empty chat is the design)', /moon-chat/.test(page.url()) && !/エラー|error/i.test(await page.locator('body').innerText()), page.url());
  await closeCtx(c);
});

await run(2, 'failure then もういちど starts a NEW job', async () => {
  const c = await newCtx('s2-fail-retry'); const m = mk(c); const { page } = c; const E = 'e2e.s2@example.test';
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  await ctl('/dev-ctl/fail?n=2', 'POST');
  await loginNew(c, E); await toAnimalDone(c, 'さくら');
  await page.waitForSelector('[data-shell-stage=generating]', { timeout: 10000 }); await m.shot('05-waiting');
  await page.waitForSelector('[data-fail]', { timeout: 30000 }); await page.waitForTimeout(800); await m.shot('06-failure'); await sizes(c, '06-failure');
  check('2: failure screen with one button', (await page.locator('button:visible').count()) === 1 && (await page.locator('[data-retry]').innerText()).includes('もういちど'));
  await page.click('[data-retry]'); await page.waitForTimeout(1000); await m.shot('07-retry-waiting');
  check('2: retry shows the waiting screen again', (await page.locator('[data-fail]').count()) === 0 && (await phase(page)) === 'pending', await phase(page));
  await finishColourToDone(c, '08');
  const seen = (await ctl('/dev-ctl/photos')).seen.slice(n0);
  check('2: generator saw 3 calls = the failed job (its one built-in provider retry) + a NEW job after もういちど', seen.length === 3, String(seen.length));
  check('2: every call, also the new job, got the photo intact', seen.length === 3 && seen.every((x) => x.head.startsWith('ffd8ff') && x.len > 2000 && !x.allZero), JSON.stringify(seen));
  const prof = await api(page, '/v1/me/profile', await tokenOf(page));
  check('2: figure exists after the retry', prof.figureVersion === 1);
  await closeCtx(c);
});

await run(3, 'reload during generation resumes the waiting screen', async () => {
  const c = await newCtx('s3-reload'); const m = mk(c); const { page } = c; const E = 'e2e.s3@example.test';
  await loginNew(c, E); await toAnimalDone(c, 'はると');
  await page.waitForSelector('[data-shell-stage=generating]', { timeout: 10000 }); await page.waitForTimeout(800);
  // (a) plain reload of the profile page
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle' }); await m.hide(); await page.waitForTimeout(1200); await m.shot('05-after-reload-waiting');
  const txt = await page.locator('body').innerText();
  check('3: /lab/login with a saved profile and no figure does NOT say おかえり', !txt.includes('おかえり') && (await page.locator('[data-cta=moon]').count()) === 0);
  check('3: it resumes the waiting screen (not the start of the flow)', (await page.locator('[data-name]').count()) === 0 && (await page.locator('[data-profile-flow]').count()) === 1, await phase(page));
  const st = await page.locator('[data-shell-stage]').count();
  check('3: waiting animation is shown or the figure is already ready (no restart)', st > 0 || (await phase(page)) === 'ready', String(st));
  await finishColourToDone(c, '06');
  const prof = await api(page, '/v1/me/profile', await tokenOf(page));
  check('3: ends with one figure', prof.figureVersion === 1);
  await closeCtx(c);
});

await run(4, 'owner case: profile saved early, job FAILED, log in again with the same email', async () => {
  const E = 'e2e.s4@example.test';
  const c = await newCtx('s4-failed-then-login'); const m = mk(c); const { page } = c;
  await ctl('/dev-ctl/fail?n=2', 'POST');
  await loginNew(c, E); await toAnimalDone(c, 'みなと');
  await page.waitForSelector('[data-fail]', { timeout: 30000 }); await m.shot('05-failed');
  const tok = await tokenOf(page);
  const prof0 = await api(page, '/v1/me/profile', tok);
  check('4: precondition: core says profile complete, no figure, job failed', prof0.complete && !prof0.figureUrl && (await api(page, '/v1/me/profile/face-photo', tok)).state === 'failed', JSON.stringify({ c: prof0.complete, f: prof0.figureUrl }));
  // the member closes everything; later: a brand-new browser session, same email, おかえり
  await page.evaluate(() => localStorage.clear()); await page.waitForTimeout(11000);
  await loginBack(c, E);
  await page.waitForTimeout(2500); await m.hide(); await m.shot('06-login-again');
  const txt = await page.locator('body').innerText();
  check('4: login again does NOT dump into おかえり / plaza', !txt.includes('おかえり') && (await page.locator('[data-cta=moon]').count()) === 0);
  check('4: lands in the profile flow with the failure screen (one button)', (await page.locator('[data-fail]').count()) === 1 && (await page.locator('button:visible').count()) === 1);
  await page.click('[data-retry]'); await page.waitForTimeout(1000); await m.shot('07-back-at-photo');
  check('4: the button takes the member back to the photo step (consent card or camera)', (await page.locator('[data-step=face]').count()) === 1, await page.locator('[data-profile-flow]').getAttribute('data-step'));
  await sizes(c, '07-photo');
  // do the photo step again and finish
  if ((await page.locator('[data-photo-consent-card]').count()) > 0) { await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]'); }
  await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(700); await m.shot('08-photo-again');
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=ears]'); await page.waitForTimeout(600);
  await page.click('[data-carousel="どうぶつ"] [data-item="3"]').catch(() => {}); await page.waitForTimeout(500);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=colour]');
  await finishColourToDone(c, '09');
  const prof = await api(page, '/v1/me/profile', await tokenOf(page));
  check('4: after redoing the photo the figure exists', prof.figureVersion === 1 && prof.complete);
  await page.click('[data-cta=start]'); await page.waitForURL('**/lab/moon-chat**'); await m.hide(); await page.waitForTimeout(6000); await m.shot('10-chat');
  check('4: 「つきへいく」 leaves the profile for the Moon chat', /moon-chat/.test(page.url()));
  await closeCtx(c);
});

await run(5, 'photo bytes through the real route: raw and multipart', async () => {
  const E = 'e2e.s5@example.test';
  const c = await newCtx('s5-bytes'); const { page } = c;
  await loginNew(c, E); await toAnimalDone(c, 'そら');
  await page.waitForSelector('[data-cta=next]:not([disabled])', { timeout: 40000 });
  const tok = await tokenOf(page);
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  const post = async (ct, body, key) => { const r = await fetch(`${CORE}/v1/me/profile/face-photo`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': ct, 'idempotency-key': key }, body }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const waitJob = () => until(async () => { const s = await fetch(`${CORE}/v1/me/profile/face-photo`, { headers: { authorization: `Bearer ${tok}` } }).then((r) => r.json()); return s.state !== 'generating' ? s : null; }, 30000, 'job done');
  const rawRes = await post('image/jpeg', jpegBuf, 'e2e-raw-' + Date.now()); await waitJob();
  const b = '----e2eBoundary' + Date.now();
  const mp = Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="photo"; filename="p.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), jpegBuf, Buffer.from(`\r\n--${b}--\r\n`)]);
  const mpRes = await post(`multipart/form-data; boundary=${b}`, mp, 'e2e-mp-' + Date.now()); await waitJob();
  const seen = (await ctl('/dev-ctl/photos')).seen.slice(n0);
  console.log('raw', rawRes.s, 'multipart', mpRes.s, JSON.stringify(seen));
  check('5: raw jpeg body accepted (202)', rawRes.s === 202, String(rawRes.s));
  check('5: multipart body accepted (202)', mpRes.s === 202, String(mpRes.s));
  check('5: both jobs ran; each photo = jpeg header, original length, not zeroed', seen.length === 2 && seen.every((s) => s.head.startsWith('ffd8ff') && s.len === jpegBuf.length && !s.allZero));
  await closeCtx(c);
});

await browser.close(); stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, bad.length ? 'FAILED' : 'OK');
process.exit(bad.length ? 1 : 0);
