// Stage 5D end to end, LOCAL ONLY (no deploy, nothing beyond 127.0.0.1, no money): the profile and the plaza / chat are LINKED (one look per member everywhere).
//   core dev:local (PGlite, console mail, FAKE figure generator, face flags ON on this test core) + the web dev server
//   A  : real sign-up through the login page + profile flow WITH a synthetic cartoon photo: face avatar, ears (wolf), round sunglasses, colour sky / full, a generated figure (?gen=fast is the web
//        mock; the core's FAKE generator makes the figure here)
//   B  : made through the real e-mail-code login + PUT /v1/me/profile (animal avatar, colour sakura / whitish, NO generated figure = the fallback path)
//   A and B become ダチ (friend code), then:  A's plaza (hero A, friend B), B's plaza (hero B, friend A), tap a friend -> chat -> back, on 390x844, 360x740, 430x932.
//   Checks: the hero / friend look keys (lib/core/memberLook.ts, printed as data-look-* by the plaza and the chat) are the same before and after tapping into chat and equal the core's saved profile;
//   no frame of the plaza or the chat shows the default red robe on a figure whose colour is sky / sakura (sampled every ~120 ms from the entry to the chat settling).
// Run (one heavy job at a time):  flock /tmp/claude-0/heavy.lock node scripts/e2e/stage5d-look.mjs
// Env: OUT (default /tmp/claude-0/s5d-out), TAG (before|after; names the video and the stills), CORE_PORT (8097), WEB_PORT (3863), WEB_URL, PW_ROOT, PW_CHROME, VIDEO=1 (default) | 0.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/s5d-out';
const TAG = process.env.TAG ?? 'after';
const CORE_PORT = process.env.CORE_PORT ?? '8097';
const WEB_PORT = process.env.WEB_PORT ?? '3863';
const CORE = `http://127.0.0.1:${CORE_PORT}`;
const WEB = process.env.WEB_URL ?? `http://localhost:${WEB_PORT}`;
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS ?? '/tmp/claude-0/m3d-tools'}/`)('sharp');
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

const core = start('pnpm', ['--filter', '@obolo/core', 'dev:local'], ROOT, { PORT: CORE_PORT, LOG_LEVEL: 'warn', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FIGURE_FAKE_DELAY_MS: '1500' });
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 120000, 'core ready');
const invites = ready.inviteCodes?.codes ?? ready.inviteCodes;
const inviteOf = (n) => { const c = invites[n]; return typeof c === 'string' ? c : c.code; };
console.log('core ready', ready.url, 'pid', core.p.pid);
const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; while ((m = re.exec(core.out()))) c = m[1]; return c; };
const nextCode = async (email) => until(() => lastCode(email), 20000, 'login code in the core terminal');
if (!process.env.WEB_URL) {
  const web = start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
  await until(async () => { try { return (await fetch(`${WEB}/login`)).ok; } catch { return false; } }, 240000, 'web ready');
  console.log('web ready', WEB, 'pid', web.p.pid);
}
const post = async (p, b, t, m = 'POST') => { const r = await fetch(CORE + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => null) }; };
const get = async (p, t) => (await (await fetch(CORE + p, { headers: { authorization: `Bearer ${t}` } })).json());

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const VIEWS = { '390': [390, 844], '360': [360, 740], '430': [430, 932] };
const newCtx = (vw, video) => browser.newContext({ viewport: { width: vw[0], height: vw[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...(video ? { recordVideo: { dir: OUT + '/video/raw-' + video, size: { width: vw[0], height: vw[1] } } } : {}) });
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const plazaUp = async (page, ms = 120000) => { await page.waitForSelector('[data-moon3d][data-core="1"]', { timeout: ms }); await page.waitForFunction(() => !!window.__moon3d, null, { timeout: ms }); await hide(page); };

// ---- a synthetic cartoon photo (never a real person)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="#c5dded"/><ellipse cx="300" cy="300" rx="170" ry="200" fill="#f5d3b5" stroke="#5a3a24" stroke-width="6"/><circle cx="240" cy="270" r="18" fill="#2a1a10"/><circle cx="360" cy="270" r="18" fill="#2a1a10"/><path d="M230 380 Q300 440 370 380" stroke="#a44" stroke-width="10" fill="none"/><rect x="170" y="520" width="260" height="280" rx="60" fill="#d9625a"/></svg>`;
const photo = { name: 'synthetic-test-photo.png', mimeType: 'image/png', buffer: await sharp(Buffer.from(svg)).png().toBuffer() };

/** A: the real login page + profile flow with the photo (face avatar: ears wolf, round sunglasses, colour sky, robe full) */
async function signupFace(page, email, invite, name) {
  const __inv = invite; { const __u = new URL(page.url()); if (!__u.searchParams.has('next')) __u.searchParams.set('next', '/lab/moon-chat'); const __q = __u.search; await page.goto(`${WEB}/join/${__inv}${__q}`, { waitUntil: 'networkidle', timeout: 120000 }); await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}); } await page.waitForSelector('[data-email]');
  await page.fill('[data-email]', email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]'); await page.waitForTimeout(900);
  await page.waitForSelector('[data-photo-consent-card]'); await page.check('[data-photo-consent=adult]'); await page.check('[data-photo-consent=own]'); await page.click('[data-photo-consent-ok]'); await page.waitForTimeout(900);
  await page.setInputFiles('[data-input-camera]', photo); await page.waitForTimeout(700);
  await page.click('[data-cta=next]'); await page.waitForTimeout(1500);
  await page.click('[data-carousel="どうぶつ"] [data-item="5"]').catch(() => {}); await page.waitForTimeout(1200);
  await page.click('[data-cta=next]'); await page.waitForTimeout(1800);
  await page.click('[data-colour-item=sky]').catch(() => {}); await page.waitForTimeout(1000); await page.click('[data-robe=full]'); await page.waitForTimeout(1200);
  await page.click('[data-cta=next]'); await page.waitForTimeout(1200);
  await page.click('[data-cta=create]'); await page.waitForSelector('[data-done]', { timeout: 30000 }); await page.waitForTimeout(800);
}
/** B: the real e-mail-code login through the API + the profile saved (animal avatar, sakura / whitish, no figure) */
async function makeB(email, invite) {
  const a = await post('/v1/auth/code/request', { email, inviteCode: invite }); if (a.s !== 200) throw new Error('request ' + JSON.stringify(a));
  const v = await post('/v1/auth/code/verify', { email, code: await nextCode(email) }); if (v.s !== 200) throw new Error('verify ' + JSON.stringify(v));
  const pr = await post('/v1/me/profile', { displayName: 'ビー', birth: { year: 1995, month: 5 }, memberColor: 'sakura', robeStyle: 'whitish', avatar: { kind: 'animal', id: 'fox' } }, v.j.token, 'PUT');
  if (pr.s !== 200) throw new Error('profile ' + JSON.stringify(pr));
  return { token: v.j.token, userId: v.j.userId, expiresAt: v.j.expiresAt };
}

/** samples frames of the page every `ms` for "default red robe" pixels (strong red, not skin / pink / orange) inside the figure column; returns the sampler's stop() -> number of frames that showed red */
function redWatch(page, ms = 140) {
  let on = true, frames = 0, red = 0; const redShots = [];
  const loop = (async () => {
    while (on) {
      try {
        const buf = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' });
        const { data, info } = await sharp(buf).resize(130, 281, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
        let n = 0; for (let i = 0; i < data.length; i += info.channels) { const r = data[i], g = data[i + 1], b = data[i + 2]; if (r > 150 && g < 70 && b < 80 && r - g > 100) n++; }
        frames++; if (n > 40) { red++; if (redShots.length < 3) redShots.push(buf); }
      } catch { /* page navigating */ }
      await new Promise((r) => setTimeout(r, ms));
    }
  })();
  return async () => { on = false; await loop; return { frames, red, redShots }; };
}

/** what the plaza says about the looks it draws (data-look-me / data-look-friend-<id>) and what the chat says (data-look-me / data-look-friend on [data-moonchat-host]) */
const plazaLooks = (page) => page.evaluate(() => { const r = document.querySelector('[data-moon3d]'); const o = {}; if (!r) return o; for (const a of r.getAttributeNames()) if (a.startsWith('data-look-')) o[a.slice(10)] = r.getAttribute(a); return o; });
const chatLooks = (page) => page.evaluate(() => { const r = document.querySelector('[data-moonchat-host] [data-moonchat]'); return r ? { me: r.getAttribute('data-look-me'), friend: r.getAttribute('data-look-friend') } : null; });

let ok = false;
let ctxA, ctxB;
const SA = [];
let vidPage = null, vidCtx = null;
try {
  // ---- accounts
  const vw0 = VIEWS['390'];
  ctxA = await newCtx(vw0, null);
  const A = await ctxA.newPage();
  A.on('pageerror', (e) => console.log('A pageerror', e.message));
  await A.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(A); await A.waitForURL('**/login**', { timeout: 30000 });
  await signupFace(A, 'tester.a5d@example.test', inviteOf(0), 'アキ');
  const sessA = await A.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session')));
  const sessB = await makeB('tester.b5d@example.test', inviteOf(1));
  // the generated figure of A (fake generator, ~1.5 s)
  let profA = null;
  for (let k = 0; k < 30; k++) { profA = await get('/v1/me/profile', sessA.token); if (profA.figureUrl) break; await new Promise((r) => setTimeout(r, 1000)); }
  check('A: saved profile has face avatar, ears, glasses, colour and a generated figure', profA.avatar?.kind === 'face' && !!profA.earsId && !!profA.glassesId && profA.memberColor === 'sky' && !!profA.figureUrl, JSON.stringify({ c: profA.memberColor, e: profA.earsId, g: profA.glassesId, f: !!profA.figureUrl, rf: !!profA.robeFigureUrl }));
  const profB = await get('/v1/me/profile', sessB.token);
  check('B: saved profile has the animal avatar, sakura / whitish, no figure', profB.memberColor === 'sakura' && profB.robeStyle === 'whitish' && !profB.figureUrl);
  // friends
  const code = (await post('/v1/me/friend-code', {}, sessA.token)).j.code.replace(/[^0-9A-Za-z]/g, '');
  const rd = await post('/v1/friends/redeem', { code }, sessB.token); check('A and B are ダチ', rd.s === 200, String(rd.s));

  // ---- one view: enter the plaza as `who`, sample for red from the first byte, read the looks, tap the friend twice, read the chat looks, back
  async function journey(label, ctx, page, sess, me, fr, shotName) {
    const stop = redWatch(page);
    await page.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(page);
    await plazaUp(page);
    await page.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === '1', null, { timeout: 60000 });
    await page.waitForTimeout(6500);
    const shot = (n) => page.screenshot({ path: `${OUT}/${TAG}-${shotName}-${n}.png` });
    await shot('1-plaza');
    const pl = await plazaLooks(page);
    const looksBefore = { me: pl['me'] ?? null, friend: pl['friend-' + fr.userId] ?? null };
    await page.evaluate((id) => window.__moon3d.tap({ kind: 'friend', id }), fr.userId); await page.waitForTimeout(3500); await shot('2-fly');
    await page.evaluate((id) => window.__moon3d.tap({ kind: 'friend', id }), fr.userId);
    await page.waitForSelector('[data-moonchat-host]', { timeout: 40000 });
    await page.waitForTimeout(700); await shot('3-chat-first');
    await page.waitForTimeout(3500); await shot('4-chat');
    const cl = await chatLooks(page);
    const plAfter = await plazaLooks(page);
    await page.keyboard.press('Escape'); await page.waitForTimeout(2500);
    if (await page.locator('[data-moonchat-host]:not([data-leaving="1"])').count()) await page.evaluate(() => document.querySelector('[data-moonchat-host] [aria-label*="もどる"], [data-moonchat-host] [data-cta=back]')?.click());
    await page.waitForFunction(() => document.querySelector('[data-moon3d]')?.getAttribute('data-phase') === 'plaza' && !document.querySelector('[data-moonchat-host]'), null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2000); await shot('5-back');
    const redRes = await stop();
    redRes.redShots.forEach((b, i) => SA.push([`${TAG}-${shotName}-RED-${i}.jpg`, b]));
    return { looksBefore, chat: cl, plAfter, red: redRes, label };
  }

  const expectKey = (p) => `${p.memberColor}|${p.robeStyle}|${p.earsId ?? ''}|${p.glassesId ?? ''}`;
  const res = {};
  for (const [vn, vw] of Object.entries(VIEWS)) {
    const ca = await newCtx(vw, vn === '390' && process.env.VIDEO !== '0' ? 'a-' + TAG : null);
    const pa = await ca.newPage();
    pa.on('pageerror', (e) => console.log('A pageerror', e.message));
    await pa.addInitScript((s) => localStorage.setItem('obolo.core.session', JSON.stringify(s)), sessA);
    res['A' + vn] = await journey('A@' + vn, ca, pa, sessA, profA, { userId: sessB.userId }, `A-${vn}`);
    if (vn === '390') { vidPage = pa; vidCtx = ca; } else await ca.close();
  }
  ctxB = await newCtx(vw0, null);
  const B = await ctxB.newPage(); await B.addInitScript((s) => localStorage.setItem('obolo.core.session', JSON.stringify(s)), sessB);
  B.on('pageerror', (e) => console.log('B pageerror', e.message));
  res.B390 = await journey('B@390', ctxB, B, sessB, profB, { userId: sessA.userId }, 'B-390');
  for (const [k, r] of Object.entries(res)) console.log(k, JSON.stringify({ before: r.looksBefore, chat: r.chat, red: { frames: r.red.frames, red: r.red.red } }));

  for (const [k, r] of Object.entries(res)) {
    const mineA = k.startsWith('A'), meP = mineA ? profA : profB, frP = mineA ? profB : profA;
    check(`${k}: the plaza states a look for me and for the friend`, !!r.looksBefore.me && !!r.looksBefore.friend, JSON.stringify(r.looksBefore));
    check(`${k}: my look in the plaza = my saved profile`, !!r.looksBefore.me && r.looksBefore.me.startsWith(expectKey(meP)), `${r.looksBefore.me} vs ${expectKey(meP)}`);
    check(`${k}: the friend's look in the plaza = their saved profile`, !!r.looksBefore.friend && r.looksBefore.friend.startsWith(expectKey(frP)), `${r.looksBefore.friend} vs ${expectKey(frP)}`);
    check(`${k}: the chat draws the SAME look for me as the plaza did (no flip)`, !!r.chat && r.chat.me === r.looksBefore.me, `${r.chat?.me} vs ${r.looksBefore.me}`);
    check(`${k}: the chat draws the SAME look for the friend as the plaza did (no flip)`, !!r.chat && r.chat.friend === r.looksBefore.friend, `${r.chat?.friend} vs ${r.looksBefore.friend}`);
    check(`${k}: no frame showed the default red robe (${r.red.frames} frames sampled)`, r.red.red === 0, `red frames ${r.red.red}`);
  }
  ok = true;
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); console.log('--- core output (tail) ---\n' + core.out().slice(-1200)); }

import('node:fs').then(({ writeFileSync }) => { for (const [n, b] of SA) writeFileSync(`${OUT}/${n}`, b); });
const v = vidPage?.video();
await vidCtx?.close().catch(() => {}); await ctxA?.close().catch(() => {}); await ctxB?.close().catch(() => {});
try { renameSync(await v.path(), `${OUT}/video/stage5d-${TAG}-A-390x844.webm`); } catch { /* */ }
await browser.close();
stopAll();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`, ok && !bad.length ? 'OK' : 'FAILED');
process.exit(ok && !bad.length ? 0 : 1);
