// Look tour, step 2 (LOCAL ONLY): every place a member's look appears, for the three accounts made by look-tour-setup.mjs, on a running real core + real web.
// Per viewer x viewport x place: still + audit (member-facing words, overflow / clipped text, tester pill, red robe frames, look keys = saved profile, same key plaza -> chat, hue of flat robes).
// Writes OUT/<TAG>/findings.json (+ stills + contact sheets + one video of viewer A at 390).
// Env: RELOGIN=1 adds the sign-out / sign-in-as-another step for viewer A (it ends A's session: run it LAST, then refresh A's token); CORE_URL, WEB_URL, OUT (/tmp/claude-0/lt-out), TAG (r1), VIEWERS (A,B,C), VPS (390,360,430,ipad), VIDEO (1), CORE_LOG, FULL=1 (all places on every viewport; default: plaza + chat + me on the extra viewports)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';

const CORE = process.env.CORE_URL ?? 'http://127.0.0.1:8101';
const WEB = process.env.WEB_URL ?? 'http://localhost:3871';
const BASE = process.env.OUT ?? '/tmp/claude-0/lt-out';
const TAG = process.env.TAG ?? 'r1';
const OUT = `${BASE}/${TAG}`;
const CORE_LOG = process.env.CORE_LOG ?? '/tmp/claude-0/lt-core.log';
const VIEWERS = (process.env.VIEWERS ?? 'A,B,C').split(',');
const VP = { '390': [390, 844], '360': [360, 740], '430': [430, 932], ipad: [820, 1180] };
const VPS = (process.env.VPS ?? '390,360,430,ipad').split(',');
mkdirSync(OUT + '/shots', { recursive: true }); mkdirSync(OUT + '/video', { recursive: true });
const S = JSON.parse(readFileSync(BASE + '/sessions.json', 'utf8'));
const { chromium } = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS ?? '/tmp/claude-0/m3d-tools'}/`)('sharp');
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hide = (p) => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
const findings = []; const shotsBy = {};
const rec = (viewer, vp, place, check, ok, note = '') => { findings.push({ viewer, vp, place, check, ok, note }); if (!ok) console.log('BAD ', viewer, vp, place, check, note); };
const expectKey = (p) => `${p.memberColor}|${p.robeStyle}|${p.earsId ?? ''}|${p.glassesId ?? ''}`;
const HUE = { sakura: 347, coral: 28, tamago: 47, wakaba: 76, mint: 179, sky: 201, fuji: 268, ruri: 222 };

/** words that must not show to a member (lab leftovers, test labels, the removed word for generated art) */
const BAD_TEXT = /テスト|テスター|デモ|ダミー|dummy|\blab\b|ラボ|\bAI\b|ＡＩ|人工知能|mock|undefined|\bnull\b|NaN|\[object|TODO|e0\d|d0\d|stand-?in/i;
async function audit(page, vp) {
  return page.evaluate(({ vw, vh, bad }) => {
    const re = new RegExp(bad, 'i');
    const out = { text: [], overflowX: document.documentElement.scrollWidth > innerWidth + 1, offscreen: [], clipped: [], tester: !!document.querySelector('[aria-label="テスター"]'), small: [] };
    const txt = document.body.innerText || '';
    for (const line of txt.split('\n')) if (re.test(line)) out.text.push(line.trim().slice(0, 60));
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
    for (const el of document.querySelectorAll('button,a,[role=button],h1,h2,b,p,span,input,select,label')) {
      if (!vis(el)) continue; const r = el.getBoundingClientRect(); const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || /^(button|a|input|select)$/i.test(el.tagName);
      if (!own) continue;
      let scroller = false; for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { const ar = a.getBoundingClientRect(); if (ar.width < vw + 1 && (r.right > ar.right + 1 || r.left < ar.left - 1)) { scroller = true; break; } } }
      if (!scroller && (r.right > vw + 1 || r.left < -1)) out.offscreen.push(`${el.tagName.toLowerCase()}:${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}@${Math.round(r.left)}-${Math.round(r.right)}`);
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && (cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis') && (el.textContent || '').trim()) out.clipped.push(`${el.tagName.toLowerCase()}:${(el.textContent || '').trim().slice(0, 20)}`);
      if (/^(button|a)$/i.test(el.tagName) && (r.height < 40 || r.width < 40) && (el.textContent || '').trim() && r.top < vh) out.small.push(`${(el.textContent || '').trim().slice(0, 12)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }, { vw: VP[vp][0], vh: VP[vp][1], bad: BAD_TEXT.source });
}
function redWatch(page, ms = 140) {
  let on = true, frames = 0, red = 0; const redShots = [];
  const loop = (async () => {
    while (on) {
      try {
        const buf = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' });
        const { data, info } = await sharp(buf).resize(130, 281, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
        let n = 0; for (let i = 0; i < data.length; i += info.channels) { const r = data[i], g = data[i + 1], b = data[i + 2]; if (r > 150 && g < 70 && b < 80 && r - g > 100) n++; }
        frames++; if (n > 40) { red++; if (redShots.length < 2) redShots.push(buf); }
      } catch { /* navigating */ }
      await sleep(ms);
    }
  })();
  return async () => { on = false; await loop; return { frames, red, redShots }; };
}
/** the dominant robe hue inside a rect (flat figures): saturated pixels outside the skin / hair browns; returns { hue, share } */
async function robeHue(page, rect) {
  const buf = await page.screenshot({ clip: { x: Math.max(0, rect.x + rect.width * 0.2), y: Math.max(0, rect.y + rect.height * 0.5), width: rect.width * 0.6, height: rect.height * 0.28 }, scale: 'css' });
  const { data, info } = await sharp(buf).resize(60, 90, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const bins = new Array(36).fill(0); let tot = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; const l = (mx + mn) / 2;
    if (d < 0.12 || l < 0.25 || l > 0.93) continue; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
    if (h > 12 && h < 55 && d < 0.5 && mx - mn < 0.45 && l < 0.75) continue; // skin / hair / wood browns
    bins[Math.floor(h / 10)]++; tot++;
  }
  if (!tot) return { hue: null, share: 0 };
  let best = 0; for (let k = 1; k < 36; k++) if (bins[k] > bins[best]) best = k;
  return { hue: best * 10 + 5, share: bins[best] / tot };
}
async function whiteShare(page, rect) {
  const buf = await page.screenshot({ clip: { x: Math.max(0, rect.x), y: Math.max(0, rect.y), width: rect.width, height: rect.height }, scale: 'css' });
  const { data, info } = await sharp(buf).resize(60, 90, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); let n = 0, t = 0;
  for (let i = 0; i < data.length; i += info.channels) { const r = data[i], g = data[i + 1], b = data[i + 2]; t++; if (Math.min(r, g, b) > 205 && Math.max(r, g, b) - Math.min(r, g, b) < 40) n++; }
  return n / t;
}
const hueClose = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d) <= 30; };

async function newCtx(vp, sess, video) {
  const ctx = await browser.newContext({ viewport: { width: VP[vp][0], height: VP[vp][1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...(video ? { recordVideo: { dir: `${OUT}/video/raw-${video}`, size: { width: VP[vp][0], height: VP[vp][1] } } } : {}) });
  if (sess) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('lt.boot')) { localStorage.setItem('obolo.core.session', JSON.stringify(s)); sessionStorage.setItem('lt.boot', '1'); } }, { token: sess.token, expiresAt: sess.expiresAt, userId: sess.userId });
  const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 160)));
  page.failed = []; page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(WEB) && !/\/_next\/|favicon|\.map$/.test(r.url())) page.failed.push(r.status() + ' ' + r.url().replace(WEB, '')); });
  return { ctx, page };
}
const plazaUp = async (page) => { await page.waitForSelector('[data-moon3d][data-core="1"]', { timeout: 150000 }); await page.waitForFunction(() => !!window.__moon3d, null, { timeout: 150000 }); await hide(page); };
const plazaLooks = (page) => page.evaluate(() => { const r = document.querySelector('[data-moon3d]'); const o = {}; if (!r) return o; for (const a of r.getAttributeNames()) if (a.startsWith('data-look-')) o[a.slice(10)] = r.getAttribute(a); return o; });
const chatLooks = (page) => page.evaluate(() => { const r = document.querySelector('[data-moonchat-host] [data-moonchat], [data-moonchat]'); return r ? { me: r.getAttribute('data-look-me'), friend: r.getAttribute('data-look-friend') } : null; });

async function tourViewer(vk, vp, { video = false, full = true } = {}) {
  const me = S[vk]; const others = Object.keys(S).filter((k) => k !== vk);
  const { ctx, page } = await newCtx(vp, me, video ? `${vk}-${vp}` : null);
  const shots = shotsBy[`${vk}-${vp}`] = [];
  const shot = async (place, n = '') => { const f = `${vk}-${vp}-${place}${n}.png`; await page.screenshot({ path: `${OUT}/shots/${f}` }); shots.push(`${OUT}/shots/${f}`); };
  const place = async (name, fn) => { try { await fn(); } catch (e) { rec(vk, vp, name, 'ran without error', false, e.message.split('\n')[0].slice(0, 140)); } };
  const auditPlace = async (name) => {
    const a = await audit(page, vp);
    rec(vk, vp, name, 'no failed image / file requests', page.failed.length === 0, [...new Set(page.failed)].slice(0, 4).join(' | ')); page.failed.length = 0;
    rec(vk, vp, name, 'no test / lab / dev wording', a.text.length === 0, a.text.join(' | '));
    rec(vk, vp, name, 'no tester pill', !a.tester);
    rec(vk, vp, name, 'no sideways scroll, nothing off the screen edge', !a.overflowX && a.offscreen.length === 0, (a.overflowX ? 'scrollX ' : '') + a.offscreen.slice(0, 4).join(' | '));
    rec(vk, vp, name, 'no clipped text', a.clipped.length === 0, a.clipped.slice(0, 4).join(' | '));
    rec(vk, vp, name, 'tap targets >= 40px', a.small.length === 0, a.small.slice(0, 4).join(' | '));
  };
  const hueCheck = async (name, who, sel) => {
    const els = await page.locator(sel).all(); let done = false;
    for (const el of els) { const r = await el.boundingBox(); if (!r || r.width < 40 || r.height < 60) continue; if (S[who].profile.robeStyle === 'whitish') { const w = await whiteShare(page, r); rec(vk, vp, name, `robe of ${S[who].name} reads whitish (white share)`, w >= 0.06, `white ${w.toFixed(2)}`); done = true; break; }
      const h = await robeHue(page, r); const want = HUE[S[who].profile.memberColor]; const ok = h.hue !== null && hueClose(h.hue, want); rec(vk, vp, name, `robe hue of ${S[who].name} (${S[who].profile.memberColor}) matches`, ok, `hue ${h.hue} share ${h.share.toFixed(2)} want ${want}`); done = true; break; }
    if (!done) rec(vk, vp, name, `robe hue of ${S[who].name}: figure found`, false, 'no flat figure box');
  };

  const only = process.env.ONLY_RELOGIN === '1';
  // 1. own profile sheet /me
  if (!only) await place('me', async () => {
    await page.goto(`${WEB}/me?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(page);
    await page.waitForSelector('[data-profile-me]', { timeout: 40000 }); await page.waitForTimeout(2500); await shot('me');
    const nm = await page.textContent('[data-profile-name]'); rec(vk, vp, 'me', 'shows my name', nm === me.name, nm);
    const col = await page.getAttribute('[data-profile-colour]', 'data-profile-colour').catch(() => null); rec(vk, vp, 'me', 'shows my colour', col === me.profile.memberColor, String(col));
    await auditPlace('me');
    await hueCheck('me', vk, '[data-profile-me] img');
  });
  // 2. plaza (hero + friends), red frames, looks
  let looksBefore = null;
  if (!only) await place('plaza', async () => {
    const stop = redWatch(page);
    await page.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(page); await plazaUp(page);
    await page.waitForFunction((n) => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === String(n), others.length, { timeout: 90000 });
    await page.waitForTimeout(3000); await shot('plaza', '-a'); await page.waitForTimeout(4500); await shot('plaza', '-b');
    const pl = await plazaLooks(page); looksBefore = pl;
    rec(vk, vp, 'plaza', `my look = saved profile`, !!pl.me && pl.me.startsWith(expectKey(me.profile)), `${pl.me} vs ${expectKey(me.profile)}`);
    for (const o of others) rec(vk, vp, 'plaza', `${S[o].name}'s look = saved profile`, !!pl['friend-' + S[o].userId] && pl['friend-' + S[o].userId].startsWith(expectKey(S[o].profile)), `${pl['friend-' + S[o].userId]} vs ${expectKey(S[o].profile)}`);
    await auditPlace('plaza');
    const r = await stop(); rec(vk, vp, 'plaza', `no red robe frame (${r.frames} frames)`, r.red === 0, `red ${r.red}`);
    r.redShots.forEach((b, i) => writeFileSync(`${OUT}/shots/${vk}-${vp}-plaza-RED-${i}.jpg`, b));
  });
  // 3. friends list
  if (!only) await place('friends', async () => {
    await page.goto(`${WEB}/friends?core=1`, { waitUntil: 'load', timeout: 120000 }); await hide(page);
    await page.waitForSelector('[data-friend]', { timeout: 40000 }); await page.waitForTimeout(2500); await shot('friends');
    const n = await page.locator('[data-friend]').count(); rec(vk, vp, 'friends', `lists ${others.length} friends`, n === others.length, String(n));
    for (const o of others) { const t = await page.locator(`[data-friend="${S[o].userId}"]`).innerText().catch(() => ''); rec(vk, vp, 'friends', `row shows ${S[o].name}`, t.includes(S[o].name), t.replace(/\n/g, ' ').slice(0, 30)); }
    const imgs = await page.locator('[data-friend] img').evaluateAll((els) => els.map((i) => ({ ok: i.naturalWidth > 0, src: (i.getAttribute('src') || '').slice(-40) })));
    rec(vk, vp, 'friends', 'friend pictures load', imgs.every((i) => i.ok), JSON.stringify(imgs.filter((i) => !i.ok)));
    await auditPlace('friends');
  });
  // 4. chat with each friend (own + friend), looks vs the plaza's
  if (full && !only) for (const o of others) await place(`chat-${S[o].name}`, async () => {
    const stop = redWatch(page);
    await page.goto(`${WEB}/chat?core=1&with=${S[o].userId}`, { waitUntil: 'load', timeout: 180000 }); await hide(page);
    await page.waitForSelector('[data-moonchat]', { timeout: 60000 }); await page.waitForTimeout(1200); await shot(`chat-${S[o].name}`, '-a'); await page.waitForTimeout(4500); await shot(`chat-${S[o].name}`, '-b');
    const cl = await chatLooks(page);
    rec(vk, vp, `chat-${S[o].name}`, 'my look = saved profile', !!cl?.me && cl.me.startsWith(expectKey(me.profile)), `${cl?.me} vs ${expectKey(me.profile)}`);
    rec(vk, vp, `chat-${S[o].name}`, `friend look = saved profile`, !!cl?.friend && cl.friend.startsWith(expectKey(S[o].profile)), `${cl?.friend} vs ${expectKey(S[o].profile)}`);
    if (looksBefore) { rec(vk, vp, `chat-${S[o].name}`, 'my look = the plaza\'s (no flip)', cl?.me === looksBefore.me, `${cl?.me} vs ${looksBefore.me}`); rec(vk, vp, `chat-${S[o].name}`, 'friend look = the plaza\'s (no flip)', cl?.friend === looksBefore['friend-' + S[o].userId], `${cl?.friend} vs ${looksBefore['friend-' + S[o].userId]}`); }
    await auditPlace(`chat-${S[o].name}`);
    await hueCheck(`chat-${S[o].name}`, o, '[data-moonchat] [data-figure] img');
    const r = await stop(); rec(vk, vp, `chat-${S[o].name}`, `no red robe frame (${r.frames} frames)`, r.red === 0, `red ${r.red}`);
    r.redShots.forEach((b, i) => writeFileSync(`${OUT}/shots/${vk}-${vp}-chat-${S[o].name}-RED-${i}.jpg`, b));
  });
  // 5. account screen
  if (full && !only) await place('account', async () => {
    await page.goto(`${WEB}/account?core=1`, { waitUntil: 'load', timeout: 120000 }); await hide(page); await page.waitForSelector('[data-me]', { timeout: 40000 }); await page.waitForTimeout(2000); await shot('account'); await auditPlace('account');
  });
  // 6. reload of the plaza (the look must come back the same)
  if (full && !only) await place('plaza-reload', async () => {
    await page.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(page); await plazaUp(page);
    await page.waitForFunction((n) => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === String(n), others.length, { timeout: 90000 });
    await page.reload({ waitUntil: 'load' }); await hide(page); await plazaUp(page);
    await page.waitForFunction((n) => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === String(n), others.length, { timeout: 90000 });
    await page.waitForTimeout(4000); await shot('plaza-reload');
    const pl = await plazaLooks(page); rec(vk, vp, 'plaza-reload', 'looks after reload = before', !!looksBefore && pl.me === looksBefore.me && others.every((o) => pl['friend-' + S[o].userId] === looksBefore['friend-' + S[o].userId]), JSON.stringify(pl).slice(0, 160));
  });
  // 7. sign out, sign in again as ANOTHER member (the e-mail code through the real login page): that member's own look everywhere, nothing of the previous one left
  if (full && vk === 'A' && vp === '390' && process.env.RELOGIN === '1') await place('relogin', async () => {
    const o = S[others[0]];
    await page.goto(`${WEB}/me?core=1`, { waitUntil: 'load', timeout: 120000 }); await hide(page); await page.waitForSelector('[data-cta=logout]'); await page.click('[data-cta=logout]'); await page.waitForURL('**/login**', { timeout: 30000 }); await hide(page); await page.waitForTimeout(1200); await shot('relogin', '-1-login');
    await page.waitForSelector('[data-cta=mode-back]'); await page.click('[data-cta=mode-back]'); await page.waitForSelector('[data-email]'); await page.waitForTimeout(400);
    const re = (t) => { const r = new RegExp(`\\[mail:console\\] to=${o.email.replace(/[.+]/g, '\\$&')}[\\s\\S]*?(\\d{6})`, 'g'); let m, c = null; while ((m = r.exec(t))) c = m[1]; return c; };
    const before = re(readFileSync(CORE_LOG, 'utf8'));
    await page.fill('[data-email]', o.email); await page.click('[data-cta=send]'); await page.waitForSelector('[data-code]');
    let code = null; for (let i = 0; i < 60 && (!code || code === before); i++) { await sleep(250); code = re(readFileSync(CORE_LOG, 'utf8')); }
    await page.fill('[data-code]', code); await page.click('[data-cta=verify]');
    await page.waitForTimeout(6000); await shot('relogin', '-2-after-login');
    rec(vk, vp, 'relogin', 'welcome-back screen shows the member\'s figure and name', (await page.locator('[data-welcome-me] img').count()) > 0 && (await page.textContent('[data-welcome-name]')) === S[others[0]].name, '');
    await auditPlace('relogin-welcome');
    rec(vk, vp, 'relogin', `login as ${o.name} reaches the welcome-back screen with a way into the plaza`, (await page.locator('[data-cta=moon]').count()) === 1, page.url());
    await page.goto(`${WEB}/me?core=1`, { waitUntil: 'load' }); await hide(page); await page.waitForSelector('[data-profile-name]', { timeout: 30000 }); await page.waitForTimeout(2000); await shot('relogin', '-3-me');
    rec(vk, vp, 'relogin', `/me now shows ${o.name}, colour ${o.profile.memberColor}`, (await page.textContent('[data-profile-name]')) === o.name && (await page.getAttribute('[data-profile-colour]', 'data-profile-colour')) === o.profile.memberColor);
    await auditPlace('relogin');
    await page.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 180000 }); await hide(page); await plazaUp(page);
    await page.waitForFunction((n) => document.querySelector('[data-moon3d]')?.getAttribute('data-friends') === String(n), 2, { timeout: 90000 }); await page.waitForTimeout(4500); await shot('relogin', '-4-plaza');
    const pl = await plazaLooks(page); rec(vk, vp, 'relogin', `plaza hero = ${o.name}'s saved look`, !!pl.me && pl.me.startsWith(expectKey(o.profile)), `${pl.me} vs ${expectKey(o.profile)}`);
  });
  const v = page.video(); await ctx.close();
  if (video && v) { try { renameSync(await v.path(), `${OUT}/video/tour-${vk}-${vp}.webm`); } catch { /* */ } }
}

for (const vp of VPS) for (const vk of VIEWERS) {
  if (!VIEWERS.includes(vk)) continue;
  const full = vp === '390' || process.env.FULL === '1';
  console.log(`--- ${vk} @ ${vp}${full ? '' : ' (short)'}`);
  await tourViewer(vk, vp, { video: vp === '390' && vk === 'A' && process.env.VIDEO !== '0', full });
}
// contact sheets: one per viewer x viewport (390 stills in a row, 2 px per css px halved)
for (const [k, files] of Object.entries(shotsBy)) {
  if (!files.length) continue;
  const th = await Promise.all(files.map((f) => sharp(f).resize({ height: 640 }).jpeg({ quality: 80 }).toBuffer({ resolveWithObject: true })));
  const cols = Math.min(8, th.length); const rows = Math.ceil(th.length / cols); const cw = Math.max(...th.map((t) => t.info.width)); const ch = 640;
  const sheet = sharp({ create: { width: cw * cols, height: ch * rows, channels: 3, background: '#222' } }).composite(th.map((t, i) => ({ input: t.data, left: (i % cols) * cw, top: Math.floor(i / cols) * ch })));
  await sheet.jpeg({ quality: 82 }).toFile(`${OUT}/sheet-${k}.jpg`);
}
writeFileSync(`${OUT}/findings.json`, JSON.stringify(findings, null, 1));
const bad = findings.filter((f) => !f.ok);
console.log(`\n${findings.length - bad.length}/${findings.length} ok`); for (const b of bad) console.log(' BAD', b.viewer, b.vp, b.place, '|', b.check, '|', b.note);
await browser.close();
process.exit(bad.length ? 1 : 0);
