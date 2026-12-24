// Friend LINKS end to end (stage 5E), LOCAL ONLY: the REAL core (scripts/e2e/real-core.ts, console mail, fake generators) and the REAL web (next dev). No deploy, no paid call.
//   A makes a link + QR -> B (signed in) opens it -> confirm -> both see each other, chat opens; C (signed out) opens it -> login -> back on the same page -> confirm;
//   crawler GET + five looks leave it valid; second use / expired / self / already friends / blocked / replaced link / non-member / rate limit / offline are calm screens;
//   the typed fallback (a pasted link, an old XXXX-XXXX code) still works; the QR decodes to the exact link; four screen sizes.
// Run (one heavy job at a time):  flock /tmp/claude-0/heavy.lock node scripts/e2e/friend-links.mjs
// Env: OUT (/tmp/claude-0/fl-out), CORE_PORT (8120), WEB_PORT (3893), WEB_URL / CORE_URL (use servers that already run; then CORE_LOG is needed for the mail codes), PW_ROOT, PW_CHROME, SIZES.
// Servers are started detached and stopped by their pid group (never pkill).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.OUT ?? '/tmp/claude-0/fl-out';
const CORE_PORT = process.env.CORE_PORT ?? '8120';
const WEB_PORT = process.env.WEB_PORT ?? '3893';
const CORE = process.env.CORE_URL ?? `http://127.0.0.1:${CORE_PORT}`;
const WEB = process.env.WEB_URL ?? `http://localhost:${WEB_PORT}`;
const SIZES = (process.env.SIZES ?? '390x844,360x740,430x932,820x1180').split(',').map((s) => s.split('x').map(Number));
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const jsQR = createRequire(`${ROOT}/apps/web/`)('jsqr');
mkdirSync(`${OUT}/shots`, { recursive: true }); mkdirSync(`${OUT}/video`, { recursive: true });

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
const until = async (f, ms, what) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await sleep(250); } };

let core = { out: () => (process.env.CORE_LOG ? readFileSync(process.env.CORE_LOG, 'utf8') : '') };
if (!process.env.CORE_URL) {
  core = start('pnpm', ['exec', 'tsx', '../../scripts/e2e/real-core.ts'], `${ROOT}/apps/core`, { PORT: CORE_PORT, INVITE_LINK_BASE: WEB, INVITE_PREVIEW_PER_MINUTE: '20', LOG_LEVEL: 'warn' });
}
const ready = await until(() => { const m = core.out().match(/\{"msg":"core dev:local ready".*\}/); return m ? JSON.parse(m[0]) : null; }, 480000, 'core ready');
const invites = [...ready.inviteCodes];
console.log('core ready', ready.url);
if (!process.env.WEB_URL) {
  start('pnpm', ['--filter', '@obolo/web', 'exec', 'next', 'dev', '-p', WEB_PORT], ROOT, { NEXT_PUBLIC_CORE_URL: CORE, NEXT_TELEMETRY_DISABLED: '1' });
  await until(async () => { try { return (await fetch(`${WEB}/login`)).ok; } catch { return false; } }, 300000, 'web ready');
}
console.log('web ready', WEB);

const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; const t = core.out(); while ((m = re.exec(t))) c = m[1]; return c; };
const nextCode = (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code');
const mailTo = (email) => core.out().includes(`[mail:console] to=${email}`);
const api = async (method, path, token, body, dev) => { const r = await fetch(CORE + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(dev ? { 'x-dev-user': dev } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
const uuidv5 = (name, ns) => { const h = createHash('sha1').update(Buffer.from(ns.replace(/-/g, ''), 'hex')).update(name, 'utf8').digest(); h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80; const x = h.subarray(0, 16).toString('hex'); return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`; };
const seed = (key) => uuidv5(`user:${key}`, '0b8a4b52-5d1c-4b0b-9a53-6f3a1c2d7e10');
const SEEDED = { mio: seed('mio'), haru: seed('haru'), mina: seed('mina'), riku: seed('riku') };
const tokenOf = (link) => link.slice(link.lastIndexOf('/') + 1);
const pathOf = (link) => new URL(link).pathname;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const hasHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

/** a browser context (iPhone-like). `session` = the raw localStorage value of a signed-in member, `dev` = a seeded test member through the dev login */
async function newCtx(tag, { size = [390, 844], video = false, session = null, perm = false } = {}) {
  const [w, h] = size;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: w < 700, hasTouch: w < 700, ...(video ? { recordVideo: { dir: `${OUT}/video/raw-${tag}`, size: { width: w, height: h } } } : {}), ...(perm ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  if (session) await ctx.addInitScript((s) => { if (!localStorage.getItem('obolo.core.session')) localStorage.setItem('obolo.core.session', s); }, session);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${tag}] pageerror`, e.message));
  return { ctx, page, tag, video };
}
async function closeCtx(c) { const v = c.video ? c.page.video() : null; await c.ctx.close(); try { if (v) renameSync(await v.path(), `${OUT}/video/${c.tag}.webm`); } catch { /* */ } }
const go = async (c, url, sel) => { await c.page.goto(url, { waitUntil: 'load', timeout: 180000 }); await hide(c.page); if (sel) await c.page.waitForSelector(sel, { timeout: 60000 }); await sleep(450); };
const shot = (c, n) => c.page.screenshot({ path: `${OUT}/shots/${c.tag}-${n}.png` });
const state = (p) => p.getAttribute('[data-friend-link]', 'data-friend-link').catch(() => null);
const linkState = async (p) => { await p.waitForSelector('[data-friend-link]', { timeout: 60000 }); await p.waitForFunction(() => document.querySelector('[data-friend-link]')?.getAttribute('data-friend-link') !== 'boot', null, { timeout: 60000 }); return state(p); };
const ringOf = async (token, dev) => ((await api('GET', '/v1/me/moon/friends?limit=50', token, undefined, dev)).j?.items ?? []).map((i) => i.userId);

/** sign a member up through the REAL login + profile flow (animal path; the face path is not what this test is about) */
async function make({ key, email, name, invite, item, colour, robe }) {
  const c = await newCtx(`setup-${key}`);
  const page = c.page;
  await go(c, `${WEB}/join/${invite}?next=/enter`, '[data-email]');
  await page.fill('[data-email]', email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
  await page.fill('[data-code]', await nextCode(email, null)); await page.click('[data-cta=verify]');
  await page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  await page.fill('[data-name]', name); await page.click('[data-cta=next]'); await page.waitForTimeout(500);
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5'); await page.click('[data-cta=next]'); await page.waitForTimeout(900);
  await page.waitForSelector('[data-carousel]', { timeout: 20000 });
  if (await page.locator('[data-mode=animal]').count()) { await page.click('[data-mode=animal]'); await page.waitForTimeout(700); }
  await page.click(`[data-carousel="どうぶつ"] [data-item="${item}"]`).catch(() => {}); await page.waitForTimeout(700);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-step=colour]'); await page.waitForTimeout(1200);
  await page.click(`[data-colour-item=${colour}]`, { force: true }).catch(() => {}); await page.waitForTimeout(700);
  await page.click(`[data-robe=${robe}]`).catch(() => {}); await page.waitForTimeout(900);
  await page.click('[data-cta=next]'); await page.waitForSelector('[data-cta=create]'); await page.waitForTimeout(700);
  await page.click('[data-cta=create]'); await page.waitForSelector('[data-done]', { timeout: 30000 }); await page.waitForTimeout(900);
  const raw = await page.evaluate(() => localStorage.getItem('obolo.core.session'));
  await c.ctx.close();
  const s = JSON.parse(raw);
  return { key, email, name, raw, token: s.token, id: s.userId };
}

/** the exact text of every calm "invalid" screen must be one and the same */
const INVALID_H1 = 'この リンクは もう つかえないよ';

try {
  const A = await make({ key: 'A', email: 'fl.a@example.test', name: 'アキ', invite: invites[0], item: 3, colour: 'sky', robe: 'full' });
  const B = await make({ key: 'B', email: 'fl.b@example.test', name: 'ビー', invite: invites[1], item: 5, colour: 'sakura', robe: 'full' });
  const C = await make({ key: 'C', email: 'fl.c@example.test', name: 'ナオ', invite: invites[2], item: 2, colour: 'fuji', robe: 'full' });
  check('three real members signed up (e-mail + 6 digits + profile flow)', !!A.id && !!B.id && !!C.id && new Set([A.id, B.id, C.id]).size === 3);
  const makeLink = async () => (await api('POST', '/v1/me/friend-link', A.token, {})).j.link;

  // ================= 1. A: the screen =================
  const ca = await newCtx('A', { session: A.raw, perm: true });
  await go(ca, `${WEB}/friends?core=1`, '[data-cta=become-friends]');
  check('(1) /friends has the one big button 「ともだちに なる」 and no code form any more', (await ca.page.locator('[data-cta=become-friends]').innerText()) === 'ともだちに なる' && (await ca.page.locator('[data-cta=show-code]').count()) === 0 && (await ca.page.locator('[data-code-in]').count()) === 0);
  await shot(ca, '01-friends-list');
  await ca.page.click('[data-cta=become-friends]'); await ca.page.waitForURL('**/friends/new**'); await hide(ca.page);
  await ca.page.waitForSelector('[data-become-qr]', { timeout: 60000 }); await sleep(600);
  const L1 = (await ca.page.locator('[data-friend-link]').innerText()).trim();
  check('(1) the link is <web>/f/<12 characters>', new RegExp(`^${WEB.replace(/[.:/]/g, '\\$&')}/f/[0-9A-HJKMNP-TV-Z]{12}$`).test(L1), L1);
  await shot(ca, '02-become-friends-qr');
  const dataUrl = await ca.page.locator('[data-become-qr]').getAttribute('src');
  const decoded = await ca.page.evaluate(async (u) => { const img = new Image(); img.src = u; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height); return { w: d.width, h: d.height, data: Array.from(d.data) }; }, dataUrl);
  const qr = jsQR(Uint8ClampedArray.from(decoded.data), decoded.w, decoded.h);
  check('(1) the QR is drawn on the device and decodes to the exact link', !!qr && qr.data === L1, qr?.data);
  const vis = await ca.page.evaluate(() => { const r = document.querySelector('[data-become-qr]').getBoundingClientRect(); return { w: r.width, ok: r.left >= 0 && r.right <= window.innerWidth }; });
  check('(1) the QR is big enough to scan from a phone screen (>= 200 CSS px) and inside the screen', vis.w >= 200 && vis.ok, JSON.stringify(vis));
  const mine = (await api('GET', '/v1/me/friend-link', A.token)).j;
  check('(1) the core shows the same link again after a reload while it is open', mine.link === L1);
  await ca.page.reload({ waitUntil: 'load' }); await hide(ca.page); await ca.page.waitForSelector('[data-become-qr]'); await sleep(500);
  check('(1) a reload of the screen shows the same link (no new one is made)', (await ca.page.locator('[data-friend-link]').innerText()).trim() === L1);
  // share: copy path (this browser has no share sheet) and the share-sheet path (stubbed)
  check('(1) the one send button says 「リンクを おくる」', (await ca.page.locator('[data-cta=send-link]').innerText()) === 'リンクを おくる');
  await ca.page.click('[data-cta=send-link]'); await sleep(400);
  const clip = await ca.page.evaluate(() => navigator.clipboard.readText());
  check('(1) no share sheet -> the link is copied (and the button says so)', clip === L1 && (await ca.page.locator('[data-cta=send-link]').innerText()) === 'コピーしたよ', clip);
  await ca.page.evaluate(() => { window.__shared = null; navigator.share = async (d) => { window.__shared = d; }; });
  await ca.page.click('[data-cta=send-link]'); await sleep(300);
  check('(1) with a share sheet -> navigator.share gets exactly the link', (await ca.page.evaluate(() => window.__shared?.url)) === L1);
  await ca.page.evaluate(() => { delete navigator.share; });

  // ================= 2. crawler + looks never spend it =================
  const crawl = await fetch(L1, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Discordbot/2.0) LINE-Spider facebookexternalhit/1.1 Twitterbot/1.0' } });
  const html = await crawl.text();
  check('(2) a crawler GET of the link page answers 200, noindex, and spends nothing', crawl.status === 200 && /noindex/.test(html) && !html.includes('アキ'));
  let looks = [];
  for (let i = 0; i < 5; i++) looks.push((await api('POST', '/v1/friends/preview', B.token, { code: tokenOf(L1) })).j);
  check('(2) five looks by B: each says valid, with the owner, nothing spent', looks.every((l) => l.valid && l.owner?.displayName === 'アキ' && !l.alreadyFriends && !l.self));
  check('(2) the owner learns nothing: A still sees the same open link and has no friends', (await api('GET', '/v1/me/friend-link', A.token)).j.link === L1 && (await ringOf(A.token)).length === 0);

  // ================= 3. B (signed in) opens it =================
  const cb = await newCtx('B', { session: B.raw });
  await go(cb, `${WEB}${pathOf(L1)}`);
  check('(3) B (signed in) sees the confirm page', (await linkState(cb.page)) === 'confirm');
  await sleep(700); await shot(cb, '03-confirm');
  check('(3) it names A, shows A\'s figure, ONE main button 「ともだちに なる」 and a quiet 「やめる」', (await cb.page.locator('h1').innerText()) === 'アキさんと ともだちに なる?' && (await cb.page.locator('[data-owner-figure]').count()) === 1 && (await cb.page.locator('[data-cta=confirm]').innerText()) === 'ともだちに なる' && (await cb.page.locator('[data-cta=cancel]').innerText()) === 'やめる' && (await cb.page.locator('[data-friend-link] button').count()) === 2);
  check('(3) just opening it made nobody a friend', (await ringOf(B.token)).length === 0);
  await cb.page.click('[data-cta=cancel]'); await cb.page.waitForURL('**/friends**'); await sleep(500);
  check('(3) 「やめる」 leaves nothing behind (not friends, link still open)', (await ringOf(B.token)).length === 0 && (await api('GET', '/v1/me/friend-link', A.token)).j.link === L1);
  await go(cb, `${WEB}${pathOf(L1)}`); await linkState(cb.page);
  await cb.page.click('[data-cta=confirm]'); await cb.page.waitForSelector('[data-friend-link=done]', { timeout: 30000 }); await sleep(700); await shot(cb, '04-done');
  check('(3) one tap: "アキさんと ともだちに なったよ" with the chat button and the list button', (await cb.page.locator('[data-done-name]').innerText()) === 'アキさんと ともだちに なったよ' && (await cb.page.locator('[data-cta=open-chat]').count()) === 1 && (await cb.page.locator('[data-cta=to-friends]').count()) === 1);
  check('(3) both see each other at once (mutual)', (await ringOf(B.token)).includes(A.id) && (await ringOf(A.token)).includes(B.id));
  await cb.page.click('[data-cta=open-chat]'); await cb.page.waitForURL(`**/chat?with=${A.id}**`, { timeout: 30000 }); await sleep(2500); await hide(cb.page); await shot(cb, '05-chat-opens');
  check('(3) the chat with A opens', cb.page.url().includes(`/chat?with=${A.id}`));
  // A's screen notices the use by itself, and the friends list gets B
  await ca.page.waitForSelector('[data-become-used]', { timeout: 30000 }); await sleep(400); await shot(ca, '06-A-link-used');
  check('(3) A\'s screen says the link was used (no name, no who) and offers a new one', (await ca.page.locator('[data-become-used]').innerText()).includes('つかわれたよ') && !(await ca.page.locator('[data-become-used]').innerText()).includes('ビー'));
  await go(ca, `${WEB}/friends?core=1`, `[data-friend="${B.id}"]`);
  check('(3) A\'s friend list shows B', true); await shot(ca, '07-A-friends-list');

  // ================= 4. second use =================
  const again = await api('POST', '/v1/friends/redeem', B.token, { code: tokenOf(L1) });
  check('(4) the same person confirming again is safe (already)', again.s === 200 && again.j.already === true);
  const cc0 = await newCtx('C0', { session: C.raw });
  await go(cc0, `${WEB}${pathOf(L1)}`);
  check('(4) a second person gets the calm "invalid" screen (one way back)', (await linkState(cc0.page)) === 'invalid' && (await cc0.page.locator('h1').innerText()) === INVALID_H1 && (await cc0.page.locator('[data-friend-link] button').count()) === 1);
  await shot(cc0, '08-used-calm');
  check('(4) and C is not a friend of A', !(await ringOf(C.token)).includes(A.id));
  await closeCtx(cc0);

  // ================= 5. C signed OUT: login, and back on the same page =================
  const L2 = await makeLink();
  check('(5) a new link replaced the old (the old one is invalid for a look too)', L2 !== L1 && (await api('POST', '/v1/friends/preview', C.token, { code: tokenOf(L1) })).j.valid === false);
  const cc = await newCtx('C', { video: true });
  await cc.page.goto(`${WEB}${pathOf(L2)}`, { waitUntil: 'load', timeout: 120000 });
  await cc.page.waitForURL('**/login**', { timeout: 60000 }); await hide(cc.page); await cc.page.waitForSelector('[data-email]'); await sleep(500);
  check('(5) not signed in -> the calm login, which remembers where to come back to (?next=/f/<token>)', cc.page.url().includes(`next=/f/${tokenOf(L2)}`), cc.page.url());
  await shot(cc, '09-login-from-link');
  check('(5) the login screen offers nothing else but e-mail (and says invite only)', (await cc.page.locator('[data-quiet]').count()) === 1 && (await cc.page.locator('input').count()) === 1);
  await cc.page.reload({ waitUntil: 'load' }); await hide(cc.page); await cc.page.waitForSelector('[data-email]');
  check('(5) a reload of the login keeps the target', cc.page.url().includes(`next=/f/${tokenOf(L2)}`));
  await cc.page.fill('[data-email]', C.email); await cc.page.click('[data-cta=send]'); await cc.page.waitForSelector('[data-code]');
  await cc.page.reload({ waitUntil: 'load' }); await hide(cc.page); await cc.page.waitForSelector('[data-email]');
  check('(5) a reload in the middle of the mail round trip keeps the target too', cc.page.url().includes(`next=/f/${tokenOf(L2)}`));
  await sleep(10500);
  const before = lastCode(C.email);
  await cc.page.fill('[data-email]', C.email); await cc.page.click('[data-cta=send]'); await cc.page.waitForSelector('[data-code]');
  await cc.page.fill('[data-code]', await nextCode(C.email, before)); await cc.page.click('[data-cta=verify]');
  await cc.page.waitForURL(`**${pathOf(L2)}**`, { timeout: 60000 }); await hide(cc.page);
  check('(5) after the 6 digits the member lands on the same /f/<token> page (no 「おかえり」 stop)', (await linkState(cc.page)) === 'confirm' && (await cc.page.locator('h1').innerText()) === 'アキさんと ともだちに なる?');
  await sleep(500); await shot(cc, '10-confirm-after-login');
  const tokC = JSON.parse(await cc.page.evaluate(() => localStorage.getItem('obolo.core.session'))).token;
  for (let i = 0; i < 5; i++) await api('POST', '/v1/friends/preview', tokC, { code: tokenOf(L2) });
  await fetch(L2, { headers: { 'user-agent': 'Twitterbot/1.0' } });
  await cc.page.click('[data-cta=confirm]'); await cc.page.waitForSelector('[data-friend-link=done]', { timeout: 30000 }); await sleep(500); await shot(cc, '11-C-done');
  check('(5) five more looks + a crawler GET did not spend it: C confirms and is a friend of A', (await ringOf(C.token)).includes(A.id) && (await ringOf(A.token)).includes(C.id));
  await closeCtx(cc);

  // ================= 6. someone who is not a member =================
  const L3 = await makeLink();
  const cs = await newCtx('S');
  await cs.page.goto(`${WEB}${pathOf(L3)}`, { waitUntil: 'load', timeout: 120000 }); await cs.page.waitForURL('**/login**'); await hide(cs.page); await cs.page.waitForSelector('[data-email]');
  await cs.page.fill('[data-email]', 'stranger@example.test'); await cs.page.click('[data-cta=send]'); await cs.page.waitForSelector('[data-code]'); await sleep(1500); await shot(cs, '12-not-a-member');
  const sText = await cs.page.locator('body').innerText();
  check('(6) a non-member gets no mail, sees nothing of the link owner, and nothing is offered', !mailTo('stranger@example.test') && !sText.includes('アキ'));
  await closeCtx(cs);

  // ================= 7. self / already friends =================
  await go(ca, `${WEB}${pathOf(L3)}`);
  check('(7) your own link: calm "this is your link", one button back to your screen', (await linkState(ca.page)) === 'self' && (await ca.page.locator('[data-friend-link] button').count()) === 1);
  await shot(ca, '13-self');
  await go(cb, `${WEB}${pathOf(L3)}`);
  check('(7) already friends: "もう ともだちだよ" with the chat button, link not spent', (await linkState(cb.page)) === 'already' && (await cb.page.locator('[data-cta=open-chat]').count()) === 1 && (await api('GET', '/v1/me/friend-link', A.token)).j.link === L3);
  await shot(cb, '14-already');

  // ================= 8. a new link replaces the old one =================
  const cv = await newCtx('V1', { });
  await go(cv, `${WEB}${pathOf(L3)}?core=1&coreUser=${SEEDED.mio}`);
  check('(8) a look as another member works on the open link (dev login of a seeded test member)', (await linkState(cv.page)) === 'confirm');
  await go(ca, `${WEB}/friends/new`, '[data-become-qr]');
  await ca.page.click('[data-cta=make]'); await sleep(1500);
  const L4 = (await ca.page.locator('[data-friend-link]').innerText()).trim();
  check('(8) 「あたらしく つくる」 gives a different link', !!L4 && L4 !== L3);
  await go(cv, `${WEB}${pathOf(L3)}`);
  check('(8) the old link is now the calm "invalid" screen', (await linkState(cv.page)) === 'invalid' && (await cv.page.locator('h1').innerText()) === INVALID_H1);
  const hOld = await cv.page.locator('body').innerText();

  // ================= 9. expired = the same screen =================
  await go(cv, `${WEB}${pathOf(L4)}`);
  check('(9) the new link works', (await linkState(cv.page)) === 'confirm');
  await fetch(`${CORE}/dev-ctl/expire-friend-links`, { method: 'POST' });
  await go(cv, `${WEB}${pathOf(L4)}`);
  const hExp = await cv.page.locator('body').innerText();
  check('(9) expired (24 h passed): the same calm screen as a replaced one', (await linkState(cv.page)) === 'invalid' && hExp === hOld, hExp.replace(/\n/g, '|'));
  await shot(cv, '15-expired');
  await go(cv, `${WEB}/f/ZZZZZZZZZZZZ`);
  check('(9) an unknown link and a garbage link look exactly the same', (await linkState(cv.page)) === 'invalid' && (await cv.page.locator('body').innerText()) === hOld);
  await go(cv, `${WEB}/f/hello`);
  check('(9) garbage in the address', (await linkState(cv.page)) === 'invalid' && (await cv.page.locator('body').innerText()) === hOld);

  // ================= 10. blocked, either way, looks like invalid =================
  const L5 = await makeLink();
  check('(10) A blocks nobody yet: the link is good for a look', (await api('POST', '/v1/friends/preview', null, { code: tokenOf(L5) }, SEEDED.haru)).j.valid === true);
  await api('POST', '/v1/blocks', null, { userId: A.id }, SEEDED.haru); // the opener blocked the owner
  const ch = await newCtx('H');
  await go(ch, `${WEB}${pathOf(L5)}?core=1&coreUser=${SEEDED.haru}`);
  check('(10) the opener blocked the owner: generic invalid screen', (await linkState(ch.page)) === 'invalid' && (await ch.page.locator('body').innerText()) === hOld);
  await api('DELETE', `/v1/blocks/${A.id}`, null, undefined, SEEDED.haru);
  await api('POST', '/v1/blocks', A.token, { userId: SEEDED.haru }); // the owner blocked the opener
  await go(ch, `${WEB}${pathOf(L5)}`);
  check('(10) the owner blocked the opener: generic invalid screen, no hint', (await linkState(ch.page)) === 'invalid' && (await ch.page.locator('body').innerText()) === hOld);
  await shot(ch, '16-blocked-looks-invalid');
  check('(10) and a confirm through the API is the same 404', (await api('POST', '/v1/friends/redeem', null, { code: tokenOf(L5) }, SEEDED.haru)).s === 404);
  await api('DELETE', `/v1/blocks/${SEEDED.haru}`, A.token);
  await closeCtx(ch);

  // ================= 11. typed fallback =================
  const L6 = await makeLink();
  const cm = await newCtx('M');
  await go(cm, `${WEB}/friends/new?core=1&coreUser=${SEEDED.mina}`, '[data-cta=have-code]');
  await shot(cm, '17-fallback-closed');
  await cm.page.click('[data-cta=have-code]'); await cm.page.waitForSelector('[data-code-in]'); await shot(cm, '18-fallback-open');
  check('(11) 「つぎへ」 stays off until the text can be a code', await cm.page.locator('[data-cta=open-code]').isDisabled());
  await cm.page.fill('[data-code-in]', `ともだち！ ${L6.toLowerCase()} よろしく`);
  check('(11) a pasted link (inside a message, lower case) is accepted', !(await cm.page.locator('[data-cta=open-code]').isDisabled()));
  await cm.page.click('[data-cta=open-code]'); await cm.page.waitForURL(`**/f/${tokenOf(L6)}**`); await hide(cm.page);
  check('(11) it opens the same confirm page', (await linkState(cm.page)) === 'confirm');
  await cm.page.click('[data-cta=confirm]'); await cm.page.waitForSelector('[data-friend-link=done]', { timeout: 30000 });
  check('(11) typed-link fallback made them friends', (await ringOf(null, SEEDED.mina)).includes(A.id));
  const oldCode = (await api('POST', '/v1/me/friend-code', A.token, {})).j.code;
  await go(cm, `${WEB}/lab/dachi?core=1&coreUser=${SEEDED.riku}`, '[data-cta=become-friends]');
  check('(11) the old /lab/dachi address still works and leads to the same screen', true);
  await go(cm, `${WEB}/friends/new?core=1&coreUser=${SEEDED.riku}`, '[data-cta=have-code]');
  await cm.page.click('[data-cta=have-code]'); await cm.page.fill('[data-code-in]', ` ${oldCode.toLowerCase().replace('-', '  ')} `);
  await cm.page.click('[data-cta=open-code]'); await cm.page.waitForURL(`**/f/${oldCode.replace('-', '')}**`); await hide(cm.page);
  check('(11) an old XXXX-XXXX code (lower case, spaces, no hyphen) goes to the same confirm page', (await linkState(cm.page)) === 'confirm');
  await cm.page.click('[data-cta=confirm]'); await cm.page.waitForSelector('[data-friend-link=done]', { timeout: 30000 });
  check('(11) old issued codes still make friends', (await ringOf(null, SEEDED.riku)).includes(A.id));
  await closeCtx(cm);

  // ================= 12. rate limit + offline =================
  const L7 = await makeLink();
  const cr = await newCtx('R');
  await go(cr, `${WEB}/friends?core=1&coreUser=${SEEDED.mio}`, '[data-cta=become-friends]');
  let limited = 0;
  for (let i = 0; i < 40 && !limited; i++) { const r = await api('POST', '/v1/friends/preview', null, { code: 'ZZZZZZZZZZZZ' }, SEEDED.mio); if (r.s === 429) limited = i + 1; }
  check('(12) looks are rationed per member (429 within about 20 a minute)', limited > 0 && limited <= 25, String(limited));
  await go(cr, `${WEB}${pathOf(L7)}`);
  check('(12) rate limited: the calm "wait" screen with one button', (await linkState(cr.page)) === 'wait' && (await cr.page.locator('[data-friend-link] button').count()) === 1);
  await shot(cr, '19-wait');
  await cr.page.route(`${CORE}/v1/friends/preview`, (r) => r.abort());
  await go(cr, `${WEB}${pathOf(L7)}`);
  check('(12) the core does not answer: the calm "つながらないよ" with a retry', (await linkState(cr.page)) === 'offline' && (await cr.page.locator('[data-cta=retry]').count()) === 1);
  await shot(cr, '20-offline');
  await closeCtx(cr);

  // ================= 13. four screen sizes =================
  await sleep(61000); // the looks of the seeded member above are rationed for a minute
  const L8 = await makeLink();
  for (const sz of SIZES) {
    const c = await newCtx(`sz-${sz.join('x')}`, { size: sz, session: A.raw });
    const o = await newCtx(`szo-${sz.join('x')}`, { size: sz });
    await go(c, `${WEB}/friends/new?core=1`, '[data-become-qr]'); await sleep(500); await shot(c, 'become-friends'); const h1 = await hasHScroll(c.page);
    const fits = await c.page.evaluate(() => { const b = document.querySelector('[data-cta=to-friends]')?.getBoundingClientRect(); const s = document.querySelector('[data-cta=send-link]')?.getBoundingClientRect(); return !!b && !!s && b.bottom <= window.innerHeight + 1 && s.bottom <= window.innerHeight + 1; });
    await c.page.click('[data-cta=have-code]'); await sleep(300); await shot(c, 'become-friends-fallback'); const h1b = await hasHScroll(c.page);
    await go(o, `${WEB}${pathOf(L8)}?core=1&coreUser=${SEEDED.mio}`); const st = await linkState(o.page); await sleep(500); await shot(o, 'confirm'); const h2 = await hasHScroll(o.page);
    const fits2 = await o.page.evaluate(() => { const b = document.querySelector('[data-cta=cancel]')?.getBoundingClientRect(); return !!b && b.bottom <= window.innerHeight + 1; });
    await go(o, `${WEB}/f/ZZZZZZZZZZZZ`); await sleep(300); await shot(o, 'invalid'); const h3 = await hasHScroll(o.page);
    await go(c, `${WEB}${pathOf(L8)}`); await sleep(300); await shot(c, 'self'); const h4 = await hasHScroll(c.page);
    check(`(13) ${sz.join('x')}: sideways scroll none, QR screen + confirm screen buttons on screen`, st === 'confirm' && !h1 && !h1b && !h2 && !h3 && !h4 && fits && fits2, JSON.stringify({ st, h1, h1b, h2, h3, h4, fits, fits2 }));
    await closeCtx(c); await closeCtx(o);
  }

  // ================= 14. the short video: A's screen with the QR -> the other person opens the link -> confirm -> the chat opens =================
  const Lv = (await api('POST', '/v1/me/friend-link', C.token, {})).j.link; // C makes it (A has used up the 10 links an hour above)
  const cd = await newCtx('demo', { video: true, session: C.raw });
  await go(cd, `${WEB}/friends/new?core=1`, '[data-become-qr]'); await sleep(2500); await shot(cd, 'demo-1-qr');
  // the other phone: B (signed in, not yet a friend of C) opens the same link
  await cd.page.evaluate((r) => localStorage.setItem('obolo.core.session', r), B.raw);
  await cd.page.goto(`${WEB}${pathOf(Lv)}`, { waitUntil: 'load' }); await hide(cd.page);
  await linkState(cd.page); await sleep(2500); await shot(cd, 'demo-2-confirm');
  await cd.page.click('[data-cta=confirm]'); await cd.page.waitForSelector('[data-friend-link=done]', { timeout: 30000 }); await sleep(2200); await shot(cd, 'demo-3-done');
  await cd.page.click('[data-cta=open-chat]'); await cd.page.waitForURL('**/chat?with=**', { timeout: 30000 }); await sleep(4000); await hide(cd.page); await shot(cd, 'demo-4-chat');
  check('(14) demo: the link made the two members friends and the chat opened', (await ringOf(C.token)).includes(B.id) && cd.page.url().includes('/chat?with='));
  await closeCtx(cd);

  await closeCtx(ca); await closeCtx(cb); await closeCtx(cv);
} catch (e) {
  console.log('ERROR', e?.stack ?? e);
  results.push({ name: 'script error', ok: false });
} finally {
  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  stopAll();
  process.exit(bad.length ? 1 : 0);
}
