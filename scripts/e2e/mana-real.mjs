// Stage 6A: avatar billing on the REAL core (AVATAR_BILLING_ENABLED, fake figure + fake 3D head generators with a fake cost) + REAL web (next dev), LOCAL ONLY (no network beyond 127.0.0.1, no paid call, no payment).
// Scenarios: 1 funded invite (admin API) > price card > success with settle (reload, double click, parallel posts safe) > /me chip | 2 failure: full refund, retry = new job | 3 invite without mana: short screen before the photo | 4 402 after the price card (race): short screen, nothing sent | 5 409 avatar_already_made: go on
// 7 = the mana history screen (マナの きろく) + operator lookup + expiry notices (the lots' dates are moved with /dev-ctl/age-lots)
// Run: flock /tmp/claude-0/heavy.lock node scripts/e2e/mana-real.mjs     Env: OUT, CORE_PORT (8092), WEB_PORT (3862), ONLY=1,2 ...
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/mana-out';
const CORE_PORT = process.env.CORE_PORT ?? '8092';
const WEB_PORT = process.env.WEB_PORT ?? '3862';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;
const ONLY = (process.env.ONLY ?? '1,2,3,4,5,6,7').split(',');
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

const core = start('pnpm', ['exec', 'tsx', '../../scripts/e2e/real-core.ts'], `${ROOT}/apps/core`, { PORT: CORE_PORT, BILLING: '1', FIGURE_FAKE_DELAY_MS: process.env.GEN_MS ?? '9000' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 120000, 'core ready');
const invites = [...ready.inviteCodes];
console.log('core ready', ready.url, 'pid', core.p.pid);
const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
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

async function newCtx(tag, size = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: size.width > 500 ? 2 : 3, isMobile: size.width < 500, hasTouch: size.width < 500, recordVideo: { dir: `${OUT}/video/raw-${tag}`, size } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${tag}] pageerror`, e.message));
  return { ctx, page, tag };
}
async function closeCtx(c) { const v = c.page.video(); await c.ctx.close(); try { renameSync(await v.path(), `${OUT}/video/${c.tag}.webm`); } catch { /* */ } }
const mk = (c) => ({
  shot: (n) => c.page.screenshot({ path: `${OUT}/shots/${c.tag}-${n}.png` }),
  hide: () => c.page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}),
});

async function loginNew(c, email, inv) {
  const { page } = c; const m = mk(c);
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle', timeout: 180000 }); await m.hide();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' }); await m.hide();
  const __inv = inv ?? invites.shift(); { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]'); await page.waitForTimeout(500);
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


const ADMIN = { 'x-admin-token': 'e2e-local-admin-token-0123456789abcdef', 'content-type': 'application/json' };
/** the operator side: mint invites with the admin API (mana in whole mana; 0 = plain) */
const adminInvite = async (mana, n = 1) => { const r = await fetch(`${CORE}/v1/admin/invites`, { method: 'POST', headers: ADMIN, body: JSON.stringify({ count: n, mana }) }); if (r.status !== 201) throw new Error('admin invite ' + r.status); return (await r.json()).codes; };
const manaOf = async (page) => (await api(page, '/v1/me/mana', await tokenOf(page)));
const holds = async () => (await ctl('/dev-ctl/holds')).open;
/** name > birth > (face step reached: the price card or the short screen is on show) */
async function toFace(c, name) {
  const { page } = c;
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]');
  await page.waitForSelector('[data-photo-consent-card], [data-mana-short]'); await page.waitForTimeout(900);
}
/** consent > photo > animal > confirm the animal (the job starts there). dbl = double click the confirm button */
async function fromConsent(c, dbl = false) {
  const { page } = c; const m = mk(c);
  await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]');
  await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(700);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=ears]'); await page.waitForTimeout(800);
  await page.click('[data-carousel="どうぶつ"] [data-item="5"]').catch(() => {}); await page.waitForTimeout(600); await m.shot('04-animal');
  if (dbl) await page.dblclick('[data-cta=next]'); else await page.click('[data-cta=next]');
}
const manaTxt = (page) => page.locator('[data-mana-balance]').first().innerText().catch(() => '');
const noNeg = [];
const sample = async (page) => { const mm = await manaOf(page); for (const k of ['totalTenths', 'giftTenths', 'gemTenths', 'operatorTenths', 'monthlyTenths']) if (mm[k] < 0) noNeg.push(k + '=' + mm[k]); return mm; };
const waitHolds0 = (ms = 30000) => until(async () => (await holds()) === 0, ms, 'holds released').then(() => true, () => false);

const run = async (id, title, fn) => {
  if (!ONLY.includes(String(id))) return;
  console.log(`\n=== scenario ${id}: ${title}`);
  try { await fn(); } catch (e) { check(`scenario ${id} crashed: ${e.message.split('\n')[0]}`, false); }
};

await run(1, 'funded invite (admin API): 88 mana, price card, success with settle, reload + double click safe, /me chip', async () => {
  const [inv] = await adminInvite(88);
  const c = await newCtx('s1-funded-success'); const m = mk(c); const { page } = c; const E = 'mana.s1@example.test';
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  await loginNew(c, E, inv); await toFace(c, 'ゆうき');
  const mm0 = await sample(page);
  check('1: a funded invite (88) starts at 88 mana, nothing held', mm0.totalTenths === 880 && mm0.giftTenths === 880 && mm0.heldTenths === 0, JSON.stringify({ t: mm0.totalTenths, g: mm0.giftTenths }));
  const card = await page.locator('[data-avatar-price]').innerText();
  check('1: price card before the consent card: maximum 86, the core note, no percent, the 6-month note', /さいだい 86 マナ/.test(card) && /じっぴに もとづくよ/.test(card) && !/[＋+]\s*\d|%|％/.test(card) && /いまの マナ\s*88/.test(card) && /マナは かった（もらった）ひから 6かげつで なくなるよ/.test(card), card.replace(/\s+/g, ' '));
  const order = await page.evaluate(() => { const a = document.querySelector('[data-avatar-price]'), b = document.querySelector('[data-photo-consent-card]'); return !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); });
  check('1: the card sits above the consent card', order);
  await m.shot('01-price-card'); await sizes(c, '01-price-card');
  await fromConsent(c, true);
  await page.waitForSelector('[data-shell-stage=generating]', { timeout: 10000 }); await page.waitForTimeout(1500); await m.shot('02-waiting');
  const mm1 = await sample(page);
  check('1: while it is made 86 is put aside (2 spendable), exactly two holds (figure + 3D head)', mm1.totalTenths === 20 && mm1.heldTenths === 860 && (await holds()) === 2, JSON.stringify({ t: mm1.totalTenths, h: mm1.heldTenths, holds: await holds() }));
  check('1: double click on the animal button started ONE job', (await ctl('/dev-ctl/photos')).seen.length - n0 === 1);
  // reload in the middle: the waiting screen again, the same single hold
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle' }); await mk(c).hide(); await page.waitForTimeout(1500); await m.shot('03-after-reload');
  const mm2 = await sample(page);
  check('1: reload during generation: waiting screen again, hold unchanged (no second hold)', (await page.locator('[data-profile-flow]').count()) === 1 && mm2.heldTenths === 860 && (await holds()) === 2 && (await phase(page)) !== 'idle', JSON.stringify({ h: mm2.heldTenths, holds: await holds(), phase: await phase(page) }));
  // two more starts while the job runs (different keys, same key): refused, never a second hold
  const tok = await tokenOf(page);
  const post = (key) => fetch(`${CORE}/v1/me/profile/face-photo`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'image/jpeg', 'idempotency-key': key }, body: jpegBuf }).then((r) => r.status);
  const sts = await Promise.all([post('dbl-a-' + Date.now()), post('dbl-b-' + Date.now()), post('dbl-a-' + Date.now())]);
  const mm3 = await sample(page);
  check('1: parallel extra starts never add a hold or a job', mm3.heldTenths === 860 && (await holds()) === 2 && (await ctl('/dev-ctl/photos')).seen.length - n0 === 1, JSON.stringify({ sts, h: mm3.heldTenths, holds: await holds(), jobs: (await ctl('/dev-ctl/photos')).seen.length - n0 }));
  await finishColourToDone(c, '04');
  check('1: the 3D head settles too: all holds released', await waitHolds0());
  const mm4 = await sample(page);
  const settles = mm4.history.filter((h) => h.reason === 'settle');
  console.log('settle rows', JSON.stringify(settles.map((h) => [h.purpose, h.deltaTenths, h.balanceAfterTenths, h.capped])), 'balance', mm4.totalTenths);
  check('1: charged = actual cost / (1 - 12.69%) x 1.08 (figure 5.2 yen -> 6.5, head 60.4 yen -> 74.8), balance 88 - 81.3 = 6.7; the rows carry the TOTAL after each (81.5, then 6.7)', settles.length === 2 && settles.some((h) => h.purpose === 'avatar_figure' && h.deltaTenths === -65 && h.balanceAfterTenths === 815) && settles.some((h) => h.purpose === 'avatar_head' && h.deltaTenths === -748 && h.balanceAfterTenths === 67) && mm4.totalTenths === 67 && mm4.heldTenths === 0, String(mm4.totalTenths));
  check('1: the balance never went negative in any sample', noNeg.length === 0, noNeg.join(','));
  await page.goto(`${WEB}/me?core=1`, { waitUntil: 'networkidle' }); await mk(c).hide(); await page.waitForSelector('[data-mana-chip]', { timeout: 15000 }); await page.waitForTimeout(800); await m.shot('05-me-chip');
  check('1: /me shows the chip with the balance (6.7)', /マナ 6\.7/.test(await page.locator('[data-mana-chip]').innerText()));
  await page.click('[data-mana-chip]'); await page.waitForSelector('[data-mana-detail]'); await page.waitForTimeout(500); await m.shot('06-me-settle');
  const det = (await page.locator('[data-mana-detail]').innerText()).replace(/\s+/g, ' ');
  console.log('detail:', det);
  check('1: the detail has a settle line per part: charge, what went back, remainder', /アバター（絵）\s*−6\.5\s*もどった 3\.5/.test(det) && /アバター（3D）\s*−74\.8\s*もどった 1\.2/.test(det) && /のこり 6\.7/.test(det) && /かげつで なくなるよ/.test(det), det);
  await sizes(c, '06-me-settle');
  await page.click('[data-mana-close]'); await page.waitForTimeout(300);
  check('1: the detail closes (とじる) and the chip stays', (await page.locator('[data-mana-detail]').count()) === 0 && (await page.locator('[data-mana-chip]').count()) === 1);
  check('1: no emoji / "AI" in the chip detail', !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(det) && !/\bAI\b/i.test(det));
  await closeCtx(c);
});

await run(2, 'failure: full refund, nothing held, retry = a NEW job and it is charged once', async () => {
  const [inv] = await adminInvite(88);
  const c = await newCtx('s2-fail-refund'); const m = mk(c); const { page } = c; const E = 'mana.s2@example.test';
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  await ctl('/dev-ctl/fail?n=2', 'POST');
  await loginNew(c, E, inv); await toFace(c, 'さくら'); await fromConsent(c);
  await page.waitForSelector('[data-shell-stage=generating]', { timeout: 10000 });
  await until(async () => (await holds()) === 2, 15000, 'holds placed').catch(() => {});
  const mmH = await sample(page); check('2: held while it runs (2 spendable)', mmH.totalTenths === 20 && mmH.heldTenths === 860, JSON.stringify([mmH.totalTenths, mmH.heldTenths]));
  await page.waitForSelector('[data-fail]', { timeout: 30000 }); await page.waitForTimeout(800); await m.shot('07-failure');
  check('2: the hold is released after the failure', await waitHolds0(15000));
  const mmF = await sample(page);
  check('2: full refund: the balance is back to the starting 88, nothing charged, nothing held', mmF.totalTenths === 880 && mmF.heldTenths === 0 && !mmF.history.some((h) => h.reason === 'settle'), JSON.stringify({ t: mmF.totalTenths, h: mmF.heldTenths, hist: mmF.history.map((h) => h.reason) }));
  await sizes(c, '07-failure');
  await page.click('[data-retry]'); await page.waitForTimeout(1500); await m.shot('08-retry-waiting');
  const mmR = await sample(page);
  check('2: retry allowed: a fresh job, held again once (two holds)', mmR.heldTenths === 860 && (await holds()) === 2, JSON.stringify([mmR.heldTenths, await holds()]));
  await finishColourToDone(c, '09');
  check('2: holds released after the 3D head', await waitHolds0());
  const mmE = await sample(page);
  check('2: charged exactly once for the avatar (6.7 left), calls = failed job (2) + new job (1)', mmE.totalTenths === 67 && (await ctl('/dev-ctl/photos')).seen.length - n0 === 3, JSON.stringify([mmE.totalTenths, (await ctl('/dev-ctl/photos')).seen.length - n0]));
  check('2: the balance never went negative', noNeg.length === 0, noNeg.join(','));
  await closeCtx(c);
});

await run(3, 'invite without mana: 0, the price card turns into the short screen BEFORE the photo; a way back', async () => {
  const [inv] = await adminInvite(0);
  const c = await newCtx('s3-short'); const m = mk(c); const { page } = c; const E = 'mana.s3@example.test';
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  await loginNew(c, E, inv); await toFace(c, 'みなと');
  const mm = await sample(page);
  check('3: an invite without mana starts at 0', mm.totalTenths === 0, String(mm.totalTenths));
  await m.shot('10-short'); await sizes(c, '10-short');
  const txt = (await page.locator('[data-mana-short]').innerText()).replace(/\s+/g, ' ');
  console.log('short:', txt);
  check('3: says not enough, shows the maximum and the balance, says it cannot be topped up now', /マナが たりないよ/.test(txt) && /さいだい 86 マナ/.test(txt) && /いまの マナ\s*0/.test(txt) && /ふやせないよ/.test(txt), txt);
  check('3: no consent card, no camera: no photo can be taken', (await page.locator('[data-photo-consent-card]').count()) === 0 && (await page.locator('[data-input-camera]').count()) === 0);
  check('3: nothing was sent to the generator and nothing was held', (await ctl('/dev-ctl/photos')).seen.length === n0 && (await holds()) === 0);
  await page.click('[data-cta=short-back]'); await page.waitForTimeout(700); await m.shot('11-short-back');
  check('3: the way back leads to the birth step (not a dead end)', (await page.locator('[data-profile-flow]').getAttribute('data-step')) === 'birth');
  check('3: balance never negative', noNeg.length === 0);
  await closeCtx(c);
});

await run(4, '402 MANA_SHORT answered by the photo route (the price card could not stop it): short screen, nothing sent', async () => {
  const [inv] = await adminInvite(0);
  const c = await newCtx('s4-402'); const m = mk(c); const { page } = c; const E = 'mana.s4@example.test';
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  let doctor = true;
  await page.route('**/v1/me/avatar/price', async (route) => { if (doctor) { const res = await route.fetch(); const j = await res.json(); await route.fulfill({ response: res, json: { ...j, enough: true, balanceTenths: 880 } }); } else await route.continue(); });
  await loginNew(c, E, inv); await toFace(c, 'そうた');
  check('4: (setup) the first price answer was doctored: consent card is open', (await page.locator('[data-photo-consent-card]').count()) === 1);
  await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]'); doctor = false; // the real answers from here on
  await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(700);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=ears]'); await page.waitForTimeout(800);
  await page.click('[data-carousel="どうぶつ"] [data-item="5"]').catch(() => {}); await page.waitForTimeout(600); await page.click('[data-cta=next]');
  await page.waitForSelector('[data-mana-short]', { timeout: 30000 }); await page.waitForTimeout(1200); await m.shot('12-402-short');
  const txt = (await page.locator('[data-mana-short]').innerText()).replace(/\s+/g, ' ');
  console.log('402 screen:', txt);
  check('4: 402 shows the short screen with the real numbers (0 of 86), no retry loop', /マナが たりないよ/.test(txt) && /いまの マナ\s*0/.test(txt) && /さいだい 86/.test(txt) && (await page.locator('[data-retry]').count()) === 0, txt);
  check('4: the generator never saw a photo and nothing is held', (await ctl('/dev-ctl/photos')).seen.length === n0 && (await holds()) === 0);
  await sizes(c, '12-402-short');
  await page.click('[data-cta=short-back]'); await page.waitForTimeout(900); await m.shot('13-402-back');
  const stp = await page.locator('[data-profile-flow]').getAttribute('data-step');
  check('4: the way back returns to the face step (price card says short again, no dead end)', stp === 'face' && (await page.locator('[data-mana-short]').count()) === 1, stp);
  await closeCtx(c);
});

await run(5, '409 avatar_already_made: the member already has an avatar, the flow goes on with it', async () => {
  const [inv] = await adminInvite(88);
  const c = await newCtx('s5-already-made'); const m = mk(c); const { page } = c; const E = 'mana.s5@example.test';
  await loginNew(c, E, inv); await toFace(c, 'はると');
  let made = false;
  await page.route('**/v1/me/profile/face-photo', async (route) => {
    if (route.request().method() !== 'POST' || made) return route.continue();
    made = true; // the avatar gets made by "another device" first (real core), then this request meets the 409
    const tok = await tokenOf(page);
    const r = await fetch(`${CORE}/v1/me/profile/face-photo`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'image/jpeg', 'idempotency-key': 'other-device-' + Date.now() }, body: jpegBuf });
    console.log('other device start', r.status);
    await until(async () => (await fetch(`${CORE}/v1/me/profile/face-photo`, { headers: { authorization: `Bearer ${tok}` } }).then((x) => x.json())).state === 'ready', 40000, 'other device figure');
    await route.continue();
  });
  await fromConsent(c);
  await page.waitForSelector('[data-avatar-made]', { timeout: 40000 }); await page.waitForTimeout(1200); await m.shot('14-already-made');
  check('5: 409 turned into a clear note (アバターは もう できているよ) on the colour step, no failure screen', (await page.locator('[data-avatar-made]').count()) === 1 && (await page.locator('[data-fail]').count()) === 0 && (await phase(page)) === 'ready');
  await sizes(c, '14-already-made');
  await finishColourToDone(c, '15');
  await waitHolds0();
  const mm = await sample(page);
  check('5: charged once only (6.7 left), no second hold', mm.totalTenths === 67 && mm.history.filter((h) => h.reason === 'settle').length === 2, String(mm.totalTenths));
  await closeCtx(c);
});

await run(6, 'the start answer is lost (network drop) while the core already holds the mana: the retry is answered 402 but the job runs: no false short screen, no second hold', async () => {
  const [inv] = await adminInvite(88);
  const c = await newCtx('s6-lost-answer'); const m = mk(c); const { page } = c; const E = 'mana.s6@example.test';
  const n0 = (await ctl('/dev-ctl/photos')).seen.length;
  let dropped = false;
  await page.route('**/v1/me/profile/face-photo', async (route) => {
    if (route.request().method() !== 'POST' || dropped) return route.continue();
    dropped = true; await route.fetch(); await route.abort('failed'); // the core started the job and held the mana; the browser never hears back
  });
  await loginNew(c, E, inv); await toFace(c, 'りく'); await fromConsent(c);
  await page.waitForSelector('[data-fail]', { timeout: 30000 }); await page.waitForTimeout(800); await m.shot('16-lost-answer');
  await until(async () => (await holds()) === 2, 15000, 'holds placed').catch(() => {});
  const mmH = await sample(page);
  check('6: the core did start the job and hold the mana (two holds)', mmH.heldTenths === 860 && (await holds()) === 2, JSON.stringify([mmH.heldTenths, await holds()]));
  await page.click('[data-retry]'); await page.waitForTimeout(2500); await m.shot('17-retry-no-false-short');
  check('6: the retry (402 from the core) does NOT show the short screen: it waits for the running job', (await page.locator('[data-mana-short]').count()) === 0 && (await phase(page)) === 'pending', await phase(page));
  await finishColourToDone(c, '18');
  await waitHolds0();
  const mm = await sample(page);
  check('6: one job only, charged once (6.7 left)', mm.totalTenths === 67 && (await ctl('/dev-ctl/photos')).seen.length - n0 === 1, JSON.stringify([mm.totalTenths, (await ctl('/dev-ctl/photos')).seen.length - n0]));
  await closeCtx(c);
});

const rowsOf = (page) => page.locator('[data-mana-row]').evaluateAll((els) => els.map((e) => ({ r: e.getAttribute('data-mana-row'), t: e.querySelector('[data-row-title]')?.textContent ?? '', a: e.querySelector('[data-row-amount]')?.textContent ?? '', b: e.querySelector('[data-row-balance]')?.textContent ?? '', n: e.querySelector('[data-row-note]')?.textContent ?? '' })));
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll('[data-mana-history] *')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1; }));
const tapOk = (page, sel) => page.locator(sel).evaluateAll((els) => els.every((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }));
async function historyShots(c, n) { const { page } = c; const m = mk(c); for (const [w, h, s] of [[360, 740, '360'], [390, 844, '390'], [430, 932, '430'], [820, 1180, 'ipad']]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); check(`7: no horizontal scroll at ${w}x${h} (${n})`, await noHScroll(page)); await m.shot(`${n}-${s}`); } await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); }
const openHist = async (c) => { await c.page.goto(`${WEB}/me/mana?core=1`, { waitUntil: 'networkidle' }); await mk(c).hide(); await c.page.waitForSelector('[data-mana-history]'); await c.page.waitForTimeout(900); };

await run(7, 'history screen (rows, totals, held, failure row, grant row), admin lookup on iPad width, expiry notices at 14/7/3/1, expiry row', async () => {
  // (a) an invite WITHOUT mana: the empty state
  { const [inv0] = await adminInvite(0); const c0 = await newCtx('s7a-empty'); await loginNew(c0, 'mana.s7a@example.test', inv0); await openHist(c0);
    check('7: empty state for a member with no mana yet (まだ きろくは ないよ), the standing note is there', (await c0.page.locator('[data-mana-empty]').count()) === 1 && /かげつで なくなるよ/.test(await c0.page.locator('[data-mana-footer]').innerText()));
    await mk(c0).shot('20-empty'); await closeCtx(c0); }
  // (b) funded signup: first row +88 / 88
  const [inv] = await adminInvite(88);
  const c = await newCtx('s7-history'); const m = mk(c); const { page } = c; const E = 'mana.s7@example.test';
  await loginNew(c, E, inv); await openHist(c);
  let rows = await rowsOf(page);
  check('7: funded signup: one row しょうたいで もらった ＋88 / のこり 88', rows.length === 1 && rows[0].t === 'しょうたいで もらった' && rows[0].a === '＋88' && rows[0].b === 'のこり 88', JSON.stringify(rows));
  check('7: the top line says いまの マナ 88, no held line, no jargon words', /いまの マナ\s*88/.test(await page.locator('[data-mana-top]').innerText()) && (await page.locator('[data-mana-held]').count()) === 0 && !/ledger|bucket|lot|hold|settle|gift|operator/i.test(await page.locator('[data-mana-history]').innerText()));
  check('7: tap targets are 44px or more (buttons)', await tapOk(page, '[data-mana-history] button'));
  await historyShots(c, '21-first-row');
  // (c) avatar: the held line while it is made, then settle rows with totals
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle' }); await m.hide(); await page.waitForSelector('[data-profile-flow]', { timeout: 30000 }); await toFace(c, 'ひなた');
  await fromConsent(c);
  await page.waitForSelector('[data-shell-stage=generating]', { timeout: 10000 }); await page.waitForTimeout(1500);
  await openHist(c);
  const heldLine = (await page.locator('[data-mana-held]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('7: while it is made the held line shows: つくっている あいだ 86 とっておくよ; the top row still totals 88', /つくっている あいだ 86 とっておくよ/.test(heldLine) && /いまの マナ\s*2/.test(await page.locator('[data-mana-now]').innerText()) && (await rowsOf(page))[0].b === 'のこり 88', heldLine);
  await m.shot('22-held');
  await page.goto(`${WEB}/lab/login?core=1`, { waitUntil: 'networkidle' }); await mk(c).hide(); await page.waitForTimeout(1500);
  await finishColourToDone(c, '23'); await waitHolds0();
  await openHist(c); rows = await rowsOf(page);
  check('7: after success: 3 rows newest first: 3D (−74.8 / 6.7), 絵 (−6.5 / 81.5), しょうたい (＋88 / 88)', rows.length === 3 && rows[0].t === 'アバターを つくった（3D）' && rows[0].a === '−74.8' && rows[0].b === 'のこり 6.7' && rows[1].t === 'アバターを つくった（絵）' && rows[1].a === '−6.5' && rows[1].b === 'のこり 81.5' && rows[2].a === '＋88', JSON.stringify(rows));
  check('7: settle rows say what went back (もどったよ) and no held line remains', rows[0].n === '1.2 マナは もどったよ' && rows[1].n === '3.5 マナは もどったよ' && (await page.locator('[data-mana-held]').count()) === 0, JSON.stringify(rows.map((r) => r.n)));
  await historyShots(c, '24-after-avatar');
  // (d) operator grant with a note
  const tok = await tokenOf(page);
  const lk = await (await fetch(`${CORE}/v1/admin/accounts/lookup`, { method: 'POST', headers: ADMIN, body: JSON.stringify({ email: E }) })).json();
  const gr = await fetch(`${CORE}/v1/admin/mana/grant`, { method: 'POST', headers: { ...ADMIN, 'idempotency-key': 'e2e-grant-' + Date.now() }, body: JSON.stringify({ userId: lk.id, mana: 5, note: 'おわび e2e' }) });
  check('7: an operator grant needs a note (without one: 400) and with one: 201', (await fetch(`${CORE}/v1/admin/mana/grant`, { method: 'POST', headers: { ...ADMIN, 'idempotency-key': 'e2e-grant-nonote' }, body: JSON.stringify({ userId: lk.id, mana: 5 }) })).status === 400 && gr.status === 201);
  await openHist(c); rows = await rowsOf(page);
  check('7: the grant row: うんえいから もらった ＋5 / のこり 11.7 (and the member sees no note)', rows[0].t === 'うんえいから もらった' && rows[0].a === '＋5' && rows[0].b === 'のこり 11.7' && !/おわび/.test(await page.locator('[data-mana-history]').innerText()), JSON.stringify(rows[0]));
  await m.shot('25-grant-row');
  // (e) the admin lookup on iPad width: the same rows
  const ca = await newCtx('s7-admin-ipad', { width: 820, height: 1180 });
  await ca.page.goto(`${WEB}/core-admin?core=1`, { waitUntil: 'networkidle', timeout: 120000 }); await mk(ca).hide();
  await ca.page.fill('[data-token]', ADMIN['x-admin-token']); await ca.page.click('[data-cta=admin-in]'); await ca.page.waitForSelector('[data-stat]'); await ca.page.waitForTimeout(600);
  await ca.page.fill('[data-mana-email]', E); await ca.page.click('[data-cta=mana-find]'); await ca.page.waitForSelector('[data-mana-admin]'); await ca.page.waitForTimeout(900);
  const aRows = await ca.page.locator('[data-mana-arow]').evaluateAll((els) => els.map((e) => ({ r: e.getAttribute('data-mana-arow'), t: e.innerText.replace(/\s+/g, ' ') })));
  check('7: admin lookup shows the same rows (grant, 3D settle, 絵 settle, invite gift) and the note', aRows.map((x) => x.r).join(',') === 'operator_grant,settle,settle,invite_gift' && /おわび e2e/.test(aRows[0].t) && /＋5/.test(aRows[0].t) && /−74\.8/.test(aRows[1].t), JSON.stringify(aRows));
  const bal = await ca.page.locator('[data-mana-balances]').innerText();
  check('7: admin balances: つかえる 11.7, the lots carry dates, the charges show cost yen and margin', /つかえる\s*11\.7/.test(bal) && (await ca.page.locator('[data-mana-lot]').count()) === 2 && (await ca.page.locator('[data-mana-charge]').count()) === 2 && /60\.4円/.test(await ca.page.locator('[data-mana-charge]').allInnerTexts().then((a) => a.join(' '))), bal.replace(/\s+/g, ' '));
  await mk(ca).shot('26-admin-lookup');
  await ca.page.fill('[data-grant-note]', ''); await ca.page.click('[data-cta=mana-grant]'); await ca.page.click('[data-cta=mana-grant]'); await ca.page.waitForTimeout(500);
  check('7: the grant without a note is refused on the screen', /めもが ひつよう/.test(await ca.page.locator('[data-msg]').innerText()) && (await ca.page.locator('[data-mana-arow]').count()) === 4);
  const aud = await (await fetch(`${CORE}/v1/admin/audit?limit=20`, { headers: ADMIN })).json();
  check('7: the lookup was written to the audit log (mana.view), no e-mail in it', aud.items.some((x) => x.action === 'mana.view') && !JSON.stringify(aud).includes('mana.s7@'));
  await closeCtx(ca);
  // (f) expiry notices with the lots moved in time
  const expiry = async () => (await api(page, '/v1/me/mana', tok)).expiry;
  await ctl('/dev-ctl/age-lots?days=100', 'POST');
  let ex = await expiry();
  check('7: 82 days left: no warning, soon list says 11.7 マナ', ex.warn === null && ex.soon[0].tenths === 117, JSON.stringify(ex));
  await page.goto(`${WEB}/me?core=1`, { waitUntil: 'networkidle' }); await mk(c).hide(); await page.waitForSelector('[data-mana-chip]'); await page.waitForTimeout(900);
  check('7: no banner and no attention dot while nothing is near', (await page.locator('[data-mana-banner]').count()) === 0 && (await page.locator('[data-mana-attn]').count()) === 0);
  const steps = [[70, 14, '11'], [6, 7, '5'], [2, 3, '3'], [2, 1, '1']]; // days aged, expected step, days left (the lots end 182 days after issue, at the end of the day before)
  for (const [d, w, left] of steps) {
    await ctl(`/dev-ctl/age-lots?days=${d}`, 'POST');
    ex = await expiry();
    check(`7: ${left} days left: warning step ${w} from the core`, ex.warn === w && ex.soon[0].warn === w, JSON.stringify([ex.warn, ex.soon[0]]));
    await page.goto(`${WEB}/me?core=1`, { waitUntil: 'networkidle' }); await mk(c).hide(); await page.waitForSelector('[data-mana-chip]'); await page.waitForTimeout(900);
    const b = await page.locator('[data-mana-banner]').innerText().catch(() => '');
    check(`7: banner at step ${w}: 11.7 マナが ... なくなるよ, the chip has the small dot`, /11\.7 マナが .*なくなるよ/.test(b) && (await page.locator('[data-mana-attn]').count()) === 1, b);
    if (w === 14) { await m.shot('27-banner-14'); await page.click('[data-cta=mana-banner-close]'); await page.waitForTimeout(400); await page.reload({ waitUntil: 'networkidle' }); await mk(c).hide(); await page.waitForSelector('[data-mana-chip]'); await page.waitForTimeout(700);
      check('7: closed once at step 14: it stays closed after a reload (never nagging)', (await page.locator('[data-mana-banner]').count()) === 0 && (await page.locator('[data-mana-attn]').count()) === 1); }
    if (w === 3) await m.shot('28-banner-3');
  }
  await page.click('[data-mana-chip]'); await page.waitForSelector('[data-mana-detail]'); await page.waitForTimeout(400); await m.shot('29-chip-detail-expiry');
  const det = (await page.locator('[data-mana-detail]').innerText()).replace(/\s+/g, ' ');
  check('7: the chip detail lists the date: このぶん 11.7 マナは Mがつ Dにち に なくなるよ, plus the 6-month note and 「きろくを みる」', /このぶん 11\.7 マナは \d+がつ \d+にち に なくなるよ/.test(det) && /かげつで なくなるよ/.test(det) && (await page.locator('[data-cta=mana-history]').count()) === 1, det);
  await page.click('[data-cta=mana-history]'); await page.waitForSelector('[data-mana-history]'); await page.waitForTimeout(700);
  check('7: 「きろくを みる」 opens the history from the chip; it shows the expiry line', (await page.locator('[data-mana-expiry-line]').count()) >= 1);
  await m.shot('30-history-from-chip');
  await ctl('/dev-ctl/age-lots?days=30', 'POST');
  await openHist(c); rows = await rowsOf(page);
  check('7: after the date: one なくなった row per lot (−6.7 then −5) and the totals 5 then 0, balance 0, no expiry line left', rows[0].r === 'expire' && rows[0].t === 'なくなった' && rows[0].a === '−5' && rows[0].b === 'のこり 0' && rows[1].r === 'expire' && rows[1].a === '−6.7' && rows[1].b === 'のこり 5' && /いまの マナ\s*0/.test(await page.locator('[data-mana-now]').innerText()) && (await page.locator('[data-mana-expiry]').count()) === 0, JSON.stringify(rows.slice(0, 2)));
  await historyShots(c, '31-expired');
  await closeCtx(c);
  // (g) a failed job: the row with what came back
  { const [inv2] = await adminInvite(88); const cf = await newCtx('s7-fail-row'); await ctl('/dev-ctl/fail?n=2', 'POST'); await loginNew(cf, 'mana.s7f@example.test', inv2); await toFace(cf, 'あおい'); await fromConsent(cf);
    await cf.page.waitForSelector('[data-fail]', { timeout: 40000 }); await waitHolds0(20000); await openHist(cf); const fr = await rowsOf(cf.page);
    check('7: failed job: two rows つくれなかった（もどった） 0 / のこり 88 (the 3D part 76 and the picture part 10 went back), no held line', fr[0]?.t === 'つくれなかった（もどった）' && fr[1]?.t === 'つくれなかった（もどった）' && fr[0].a === '0' && fr[0].b === 'のこり 88' && [fr[0].n, fr[1].n].sort().join('|') === '10 マナは もどったよ|76 マナは もどったよ' && (await cf.page.locator('[data-mana-held]').count()) === 0, JSON.stringify(fr.slice(0, 3)));
    await mk(cf).shot('32-failed-row'); await closeCtx(cf); }
});

await browser.close(); stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, bad.length ? 'FAILED' : 'OK');
process.exit(bad.length ? 1 : 0);
