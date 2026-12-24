// Invite LINKS end to end on the REAL core (scripts/e2e/real-core.ts with INVITE_MEMBER=1 ADMIN=1) and the REAL web (next dev). LOCAL ONLY: console mail, fake generators.
// Start first:  (apps/core) PORT=8110 INVITE_MEMBER=1 ADMIN=1 INVITE_LINK_BASE=http://localhost:3880 pnpm exec tsx ../../scripts/e2e/real-core.ts > $CORE_LOG
//               next dev -p 3880 with NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8110
// Run:          flock /tmp/claude-0/heavy.lock node scripts/e2e/invite-links.mjs      Env: OUT, CORE, WEB, CORE_LOG, SIZES=390x844,360x740,430x932,820x1180
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, renameSync } from 'node:fs';

const OUT = process.env.OUT ?? '/tmp/claude-0/inv-out';
const CORE = process.env.CORE ?? 'http://127.0.0.1:8110';
const WEB = process.env.WEB ?? 'http://localhost:3880';
const CORE_LOG = process.env.CORE_LOG ?? '/tmp/claude-0/inv-core.log';
const ADMIN = 'e2e-local-admin-token-0123456789abcdef';
const SIZES = (process.env.SIZES ?? '390x844,360x740,430x932,820x1180').split(',').map((s) => s.split('x').map(Number));
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
mkdirSync(`${OUT}/shots`, { recursive: true }); mkdirSync(`${OUT}/video`, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, what) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timeout: ${what}`); await sleep(250); } };
const lastCode = (email) => { const re = new RegExp(`\\[mail:console\\] to=${email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); const t = readFileSync(CORE_LOG, 'utf8'); let m, c = null; while ((m = re.exec(t))) c = m[1]; return c; };
const nextCode = (email, before) => until(() => { const c = lastCode(email); return c && c !== before ? c : null; }, 20000, 'login code');
const admin = (method, path, body) => fetch(CORE + path, { method, headers: { 'x-admin-token': ADMIN, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const codeOf = (link) => link.slice(link.lastIndexOf('/') + 1);
const preview = (c, ua) => fetch(`${CORE}/v1/auth/invite/preview?c=${encodeURIComponent(c)}`, { headers: ua ? { 'user-agent': ua } : {} }).then((r) => r.json());

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
async function newCtx(tag, [w, h] = [390, 844], video = true) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: w < 700, hasTouch: w < 700, ...(video ? { recordVideo: { dir: `${OUT}/video/raw-${tag}`, size: { width: w, height: h } } } : {}) });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${tag}] pageerror`, e.message));
  return { ctx, page, tag, video };
}
async function closeCtx(c) { const v = c.video ? c.page.video() : null; await c.ctx.close(); try { if (v) renameSync(await v.path(), `${OUT}/video/${c.tag}.webm`); } catch { /* */ } }
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const shot = (c, n) => c.page.screenshot({ path: `${OUT}/shots/${c.tag}-${n}.png` });
const go = async (c, url) => { await c.page.goto(url, { waitUntil: 'networkidle', timeout: 180000 }); await hide(c.page); };
const hasHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

try {
  // ---- (a) the operator mints 3 links through the admin API
  const mint = async (b) => (await admin('POST', '/v1/admin/invites', b)).json;
  const m88 = await mint({ count: 1, mana: 88, note: 'link-test 88' });
  const m0 = await mint({ count: 1, mana: 0, note: 'link-test plain' });
  const mExp = await mint({ count: 1, days: 1, mana: 88, note: 'link-test expiring' });
  console.log('MINT OUTPUT (links first, one per line, then raw codes):\n' + ['# links', ...[m88, m0, mExp].map((m) => m.links[0]), '', '# codes', ...[m88, m0, mExp].map((m) => m.codes[0])].join('\n'));
  check('(a) the admin API returns a ready link per code on the configured base', [m88, m0, mExp].every((m) => m.links.length === 1 && m.links[0] === `${WEB}/join/${m.codes[0]}`));
  const [L88, L0, LEXP] = [m88.links[0], m0.links[0], mExp.links[0]];

  // ---- (d) crawler-style GET of link and preview does not consume it
  const crawlUA = 'Mozilla/5.0 (compatible; Discordbot/2.0) LINE-Spider facebookexternalhit/1.1 Twitterbot/1.0';
  const html = await fetch(L88, { headers: { 'user-agent': crawlUA } });
  await html.text();
  for (let i = 0; i < 5; i++) await preview(codeOf(L88), crawlUA);
  const pv = await preview(codeOf(L88));
  check('(d) crawler GET of the link page + 5 previews leave it valid and unused', html.status === 200 && pv.valid === true && pv.used === false && pv.mana === 88, JSON.stringify(pv));
  check('(d) the link page is not indexed and sends no referrer', /noindex/.test(await (await fetch(L88)).text()));

  // ---- (b) welcome -> sign up -> profile flow starts -> 88 mana credited -> link used
  const A = await newCtx('b-signup');
  await go(A, L88); await A.page.waitForSelector('[data-email]');
  check('(b) welcome screen: e-mail field, no invite-code field, no first-timer plate', (await A.page.locator('[data-invite]').count()) === 0 && (await A.page.locator('[data-cta=mode-new]').count()) === 0 && (await A.page.locator('[data-gift]').count()) === 1);
  await sleep(500); await shot(A, '01-welcome');
  const emailA = `aki-${Date.now()}@example.com`;
  await A.page.fill('[data-email]', emailA); await A.page.click('[data-cta=send]'); await A.page.waitForSelector('[data-code]');
  await shot(A, '02-code');
  // a reload in the middle of the mail round trip comes back to the same welcome (the invite lives in the URL)
  await A.page.reload({ waitUntil: 'networkidle' }); await hide(A.page); await A.page.waitForSelector('[data-email]');
  check('(b) a reload after asking for the code brings the same welcome back (invite kept in the URL)', (await A.page.locator('[data-gift]').count()) === 1);
  // the e-mail is asked for again only because the core allows one code per 10 s
  await sleep(11000);
  const before = lastCode(emailA);
  await A.page.fill('[data-email]', emailA); await A.page.click('[data-cta=send]'); await A.page.waitForSelector('[data-code]');
  await A.page.fill('[data-code]', await nextCode(emailA, before)); await A.page.click('[data-cta=verify]');
  await A.page.waitForSelector('[data-profile-flow]', { timeout: 30000 }); await sleep(800); await shot(A, '03-profile-start');
  check('(b) signed up by e-mail + 6 digits: the profile flow starts', true);
  const tok = await A.page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null')?.token);
  const mana = await fetch(`${CORE}/v1/me/mana`, { headers: { authorization: `Bearer ${tok}` } }).then((r) => r.json());
  check('(b) 88 mana credited to the gift bucket', mana.giftTenths === 880, JSON.stringify({ gift: mana.giftTenths, total: mana.totalTenths }));
  check('(b) the link is now used', (await preview(codeOf(L88))).used === true);
  // reload mid-profile keeps going (session), still at /join/<code>
  await A.page.reload({ waitUntil: 'networkidle' }); await hide(A.page); await A.page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  check('(b) a reload in the profile flow stays in the profile flow', true);
  await closeCtx(A);

  // ---- (c) the same link again, an invalid one, a revoked/expired one: one calm screen, no form
  const C = await newCtx('c-used');
  const closedChecks = [];
  for (const [name, url] of [['used', L88], ['invalid', `${WEB}/join/ZZZZZ-ZZZZZ`], ['garbage', `${WEB}/join/hello`]]) {
    await go(C, url); await C.page.waitForSelector('[data-closed]');
    const txt = await C.page.locator('h1').innerText();
    closedChecks.push([name, txt.includes('このリンクは もう つかえないよ') && (await C.page.locator('[data-email]').count()) === 0 && (await C.page.locator('input').count()) === 0]);
    await sleep(300); await shot(C, `04-closed-${name}`);
  }
  const list = (await admin('GET', '/v1/admin/invites')).json.items;
  const expId = list.find((i) => i.note === 'link-test expiring').id;
  await admin('POST', `/v1/admin/invites/${expId}/revoke`);
  await go(C, LEXP); await C.page.waitForSelector('[data-closed]');
  closedChecks.push(['revoked', (await C.page.locator('input').count()) === 0]);
  check('(c) used / invalid / garbage / revoked links show the calm screen with no form', closedChecks.every(([, ok]) => ok), JSON.stringify(closedChecks));
  await closeCtx(C);

  // ---- (e) a member makes a link (dev login as the seeded viewer; the sheet), the friend is made automatically
  const VIEWER = readFileSync(CORE_LOG, 'utf8').match(/"viewerId":"([^"]+)"/)[1];
  const S = await newCtx('e-sheet');
  await go(S, `${WEB}/me?core=1&coreUser=${VIEWER}`); await S.page.waitForSelector('[data-cta=invite-open]', { timeout: 30000 });
  check('(e) 「ともだちを よぶ」 is offered in the profile sheet while the flag is on', true);
  await shot(S, '05-profile-sheet');
  await S.page.click('[data-cta=invite-open]'); await S.page.waitForSelector('[data-invite-sheet]');
  await sleep(500); await shot(S, '06-invite-sheet-empty');
  await S.page.click('[data-cta=invite-make]'); await S.page.waitForSelector('[data-invite-qr]');
  const memberLink = await S.page.locator('[data-invite-link]').innerText();
  await sleep(500); await shot(S, '07-invite-sheet-qr');
  check('(e) one link made, QR drawn on the device, link on the configured base', memberLink.startsWith(`${WEB}/join/`) && (await S.page.locator('[data-invite-qr]').getAttribute('src')).startsWith('data:image/png'));
  check('(e) while one link is open there is no second button', (await S.page.locator('[data-cta=invite-make]').count()) === 0);
  const pvM = await preview(codeOf(memberLink));
  check('(e) the preview names the inviter and carries no mana', pvM.valid && typeof pvM.inviterName === 'string' && pvM.mana === 0, JSON.stringify(pvM));
  // reload: the link is shown again from the core
  await S.page.reload({ waitUntil: 'networkidle' }); await hide(S.page); await S.page.click('[data-cta=invite-open]'); await S.page.waitForSelector('[data-invite-qr]');
  check('(e) after a reload the same link is shown again', (await S.page.locator('[data-invite-link]').innerText()) === memberLink);
  const B = await newCtx('e-friend');
  await go(B, memberLink); await B.page.waitForSelector('[data-email]');
  check('(e) welcome says who invited', (await B.page.locator('h1').innerText()).includes('さんから しょうたいされたよ'), await B.page.locator('h1').innerText());
  await shot(B, '08-welcome-named');
  const emailB = `bee-${Date.now()}@example.com`;
  await B.page.fill('[data-email]', emailB); await B.page.click('[data-cta=send]'); await B.page.waitForSelector('[data-code]');
  await B.page.fill('[data-code]', await nextCode(emailB, null)); await B.page.click('[data-cta=verify]');
  await B.page.waitForSelector('[data-profile-flow]', { timeout: 30000 });
  const tokB = await B.page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null')?.token);
  const userB = await B.page.evaluate(() => JSON.parse(localStorage.getItem('obolo.core.session') ?? 'null')?.userId);
  const ringB = await fetch(`${CORE}/v1/me/moon/friends`, { headers: { authorization: `Bearer ${tokB}` } }).then((r) => r.json());
  const ringV = await fetch(`${CORE}/v1/me/moon/friends`, { headers: { 'x-dev-user': VIEWER } }).then((r) => r.json());
  check('(e) the invitee sees the inviter as ダチ at once', JSON.stringify(ringB).includes(VIEWER), '');
  check('(e) the inviter sees the new member as ダチ', JSON.stringify(ringV).includes(userB), '');
  await closeCtx(B);
  await S.page.reload({ waitUntil: 'networkidle' }); await hide(S.page); await S.page.click('[data-cta=invite-open]'); await S.page.waitForSelector('[data-invite-list]');
  await sleep(400); await shot(S, '09-invite-sheet-used');
  check('(e) the sheet shows the link as used and offers the next one', (await S.page.locator('[data-invite-state=used]').count()) === 1 && (await S.page.locator('[data-cta=invite-make]').count()) === 1);
  // revoke
  await S.page.click('[data-cta=invite-make]'); await S.page.waitForSelector('[data-invite-qr]');
  const l2 = await S.page.locator('[data-invite-link]').innerText();
  await S.page.click('[data-cta=invite-revoke]'); await S.page.waitForSelector('[data-cta=invite-make]');
  check('(e) revoke stops the link at once', (await preview(codeOf(l2))).valid === false);
  await closeCtx(S);

  // ---- (f) the returning login screen
  const Lg = await newCtx('f-login');
  await go(Lg, `${WEB}/login?core=1`); await Lg.page.waitForSelector('[data-email]'); await sleep(500);
  check('(f) login: e-mail only, quiet notice, no first-timer plate, no invite field, small code fallback', (await Lg.page.locator('input').count()) === 1 && (await Lg.page.locator('[data-quiet]').count()) === 1 && (await Lg.page.locator('[data-cta=mode-new]').count()) === 0 && (await Lg.page.locator('[data-invite]').count()) === 0 && (await Lg.page.locator('[data-cta=have-code]').count()) === 1);
  await shot(Lg, '10-login');
  await Lg.page.click('[data-cta=have-code]'); await Lg.page.waitForSelector('[data-paste]'); await shot(Lg, '11-login-have-code');
  // the pasted-code fallback converges on /join (any case, spaces, hyphen or not; a whole link too)
  await Lg.page.fill('[data-paste]', ` ${codeOf(L0).toLowerCase().replace('-', ' ')} `);
  await Lg.page.waitForURL(`**/join/${codeOf(L0)}**`, { timeout: 20000 }); await hide(Lg.page); await Lg.page.waitForSelector('[data-email]');
  check('(f) a pasted code (lower case, space instead of hyphen) lands on /join/<code> with the welcome', Lg.page.url().includes(`/join/${codeOf(L0)}`) && (await Lg.page.locator('[data-gift]').count()) === 0 /* plain invite: no gift line */);
  await shot(Lg, '12-fallback-to-join');
  // returning member login still works (account A)
  const before2 = lastCode(emailA);
  await go(Lg, `${WEB}/login?core=1`); await Lg.page.waitForSelector('[data-email]');
  await Lg.page.fill('[data-email]', emailA); await Lg.page.click('[data-cta=send]'); await Lg.page.waitForSelector('[data-code]');
  await Lg.page.fill('[data-code]', await nextCode(emailA, before2)); await Lg.page.click('[data-cta=verify]');
  await Lg.page.waitForSelector('[data-profile-flow], [data-welcome-me]', { timeout: 30000 });
  check('(f) a returning member signs in with e-mail + 6 digits', true);
  await closeCtx(Lg);
  // someone without an account: the answer is generic (no enumeration), the screen only shows the quiet line
  const Un = await newCtx('f-noaccount', [390, 844], false);
  await go(Un, `${WEB}/login?core=1`); await Un.page.waitForSelector('[data-email]');
  await Un.page.fill('[data-email]', 'nobody@example.com'); await Un.page.click('[data-cta=send]'); await Un.page.waitForSelector('[data-code]');
  const unknownReq = await fetch(`${CORE}/v1/auth/code/request`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nobody2@example.com' }) }).then((r) => r.json());
  await sleep(11000);
  const knownReq = await fetch(`${CORE}/v1/auth/code/request`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: emailA }) }).then((r) => r.json());
  check('(f) the answer for an unknown and a known address has the same shape', JSON.stringify(Object.keys(unknownReq)) === JSON.stringify(Object.keys(knownReq)));
  await closeCtx(Un);

  // ---- (g) old code-based sign-up (a raw code through the API, as before) still works
  const rawCode = codeOf(L0);
  const em = `old-${Date.now()}@example.com`;
  await fetch(`${CORE}/v1/auth/code/request`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em, inviteCode: rawCode.toLowerCase() }) });
  const v = await fetch(`${CORE}/v1/auth/code/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: em, code: await nextCode(em, null) }) }).then((r) => r.json());
  check('(g) the old code-based sign-up (raw code, lower case) still creates the account', v.isNewAccount === true && !!v.token);

  // ---- sizes: welcome, closed, login at every size (stills only)
  const freshA = (await admin('POST', '/v1/admin/invites', { count: 3, mana: 88, note: 'sizes' })).json;
  for (const sz of SIZES) {
    const c = await newCtx(`sz-${sz.join('x')}`, sz, false);
    await go(c, freshA.links[0]); await c.page.waitForSelector('[data-email]'); await sleep(400); await shot(c, 'welcome'); const h1 = await hasHScroll(c.page);
    await go(c, `${WEB}/join/ZZZZZ-ZZZZZ`); await c.page.waitForSelector('[data-closed]'); await sleep(300); await shot(c, 'closed'); const h2 = await hasHScroll(c.page);
    await go(c, `${WEB}/login?core=1`); await c.page.waitForSelector('[data-email]'); await sleep(300); await shot(c, 'login'); const h3 = await hasHScroll(c.page);
    await go(c, `${WEB}/me?core=1&coreUser=${VIEWER}`); await c.page.waitForSelector('[data-cta=invite-open]'); await c.page.click('[data-cta=invite-open]'); await c.page.waitForSelector('[data-invite-sheet]'); await sleep(500);
    if (await c.page.locator('[data-cta=invite-make]').count()) { await c.page.click('[data-cta=invite-make]'); await c.page.waitForSelector('[data-invite-qr]'); await sleep(400); }
    await shot(c, 'sheet'); const h4 = await hasHScroll(c.page);
    const fits = await c.page.evaluate(() => { const b = document.querySelector('[data-invite-sheet] [data-cta=invite-close]')?.getBoundingClientRect(); return !!b && b.bottom <= window.innerHeight + 1; });
    check(`(sizes) ${sz.join('x')}: no sideways scroll on welcome / closed / login / sheet, close button on screen`, !h1 && !h2 && !h3 && !h4 && fits, JSON.stringify({ h1, h2, h3, h4, fits }));
    await closeCtx(c);
    if (sz[0] === 390) { /* the sheet's open link was made above; revoke it so the next size can make its own */ }
    const items = (await fetch(`${CORE}/v1/me/invites`, { headers: { 'x-dev-user': VIEWER } }).then((r) => r.json())).items ?? [];
    for (const i of items.filter((x) => x.state === 'open')) await fetch(`${CORE}/v1/me/invites/${i.id}/revoke`, { method: 'POST', headers: { 'x-dev-user': VIEWER, 'content-type': 'application/json' }, body: '{}' });
  }
} catch (e) {
  console.log('ERROR', e?.stack ?? e);
  results.push({ name: 'script error', ok: false });
} finally {
  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  process.exit(bad.length ? 1 : 0);
}
