// The Temple on Earth, the hall (stage T1) end to end on the REAL core (scripts/e2e/real-core.ts) and the REAL web (next dev). LOCAL ONLY: console mail, fake generators, no network beyond 127.0.0.1.
// Start first (two terminals, stopped by pid afterwards, never pkill):
//   (apps/core) PORT=8120 BILLING=1 INVITE_MEMBER=1 ADMIN=1 INVITE_LINK_BASE=http://localhost:3890 pnpm exec tsx ../../scripts/e2e/real-core.ts > $CORE_LOG
//   (apps/web)  NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8120 pnpm exec next dev -p 3890
// Run:  flock /tmp/claude-0/heavy.lock node scripts/e2e/temple.mjs     Env: OUT, CORE, WEB, CORE_LOG, SIZES=390x844,360x740,430x932,820x1180, SHARP (path of the sharp module for the synthetic photo)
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
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 700 ? 2 : 1.5, isMobile: w < 700, hasTouch: w < 700, ...(video ? { recordVideo: { dir: `${OUT}/video/raw-${tag}`, size: { width: w, height: h } } } : {}) });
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

let session = process.env.REUSE === '1' ? (() => { try { return readFileSync(`${OUT}/session.txt`, 'utf8'); } catch { return null; } })() : null;
try {
  // ---- (0) closed without the core flag: a calm note, nothing requested from the core
  const Z = await newCtx('z0', [390, 844], false, null, false); // (the sign-up pages belong to the profile flow: only page errors are watched there)
  let coreCalls = 0; Z.page.on('request', (r) => { if (r.url().startsWith(CORE)) coreCalls++; });
  await Z.page.goto(`${WEB}/temple`, { waitUntil: 'networkidle', timeout: 240000 }); await hide(Z.page);
  await Z.page.waitForSelector('[data-temple-state=off]'); await shot(Z, '00-no-flag');
  check('(0) without ?core=1 the temple is closed and asks the core for nothing', coreCalls === 0, String(coreCalls));
  // ---- (1) not signed in -> the login page, with its way back here
  await Z.page.goto(`${WEB}/temple?core=1`, { waitUntil: 'load', timeout: 240000 }); await hide(Z.page);
  await Z.page.waitForURL('**/login**', { timeout: 30000 });
  check('(1) not signed in -> /login?next=/temple', Z.page.url().includes('next=/temple'), Z.page.url());
  // ---- (2) sign up (a funded invite when the core has billing on), then the login hands back to the temple (REUSE=1: a session from an earlier run of the same core)
  if (!session) {
  const mint = await admin('POST', '/v1/admin/invites', { count: 1, mana: 88, note: 'temple e2e' });
  const invite = mint.json?.codes?.[0] ?? JSON.parse(readFileSync(CORE_LOG, 'utf8').match(/\{"msg":"core dev:local ready".*\}/)?.[0] ?? '{}').inviteCodes?.[0];
  await signup(Z.page, `temple-${Date.now()}@example.com`, typeof invite === 'string' ? invite : invite.code, 'ハル');
  await Z.page.click('[data-cta=start]');
  await Z.page.waitForURL('**/temple**', { timeout: 60000 });
  check('(2) after sign-up the login sends the new member to /temple (next=/temple)', Z.page.url().includes('/temple'), Z.page.url());
  session = await Z.page.evaluate(() => localStorage.getItem('obolo.core.session'));
  writeFileSync(`${OUT}/session.txt`, session);
  }
  await closeCtx(Z);

  // ---- (3) the walk-through on iPhone portrait 390x844 (video)
  const A = await newCtx('iphone', [390, 844], true, session);
  const { page } = A;
  await page.goto(`${WEB}/temple?core=1&area=hall`, { waitUntil: 'load', timeout: 240000 }); await templeUp(A);
  check('(3) the hall is up: canvas, the exit plate, three station labels', (await page.locator('[data-temple-canvas]').count()) === 1 && (await page.locator('[data-temple-exit]').count()) === 1 && (await page.locator('[data-temple-label]').count()) === 3);
  await page.waitForSelector('[data-temple-bubble]', { timeout: 15000 }); await sleep(900);
  check('(3) MONBAN greets by himself once (first line)', /ようこそ/.test(await page.locator('[data-temple-bubble]').innerText()));
  await shot(A, '01-arrival');
  await page.click('[data-temple-bubble]'); await sleep(500);
  check('(3) a tap on the bubble goes to the second line', /しょうたい/.test(await page.locator('[data-temple-bubble]').innerText()));
  await page.click('[data-temple-bubble]'); await sleep(500); await shot(A, '02-monban-line3');
  check('(3) the third line points at the round marks', /しるし/.test(await page.locator('[data-temple-bubble]').innerText()));
  await page.click('[data-temple-bubble]'); await sleep(400);
  check('(3) the bubble closes after the last line', (await page.locator('[data-temple-bubble]').count()) === 0);
  // tapping MONBAN himself opens it again
  await page.evaluate(() => window.__temple.tap({ kind: 'monban' })); await sleep(400);
  check('(3) a tap on MONBAN opens his words again', (await page.locator('[data-temple-bubble]').count()) === 1);
  await page.click('[data-temple-bubble]'); await page.click('[data-temple-bubble]'); await page.click('[data-temple-bubble]'); await sleep(300);

  // walking: press and hold above the hero (the Moon's steering), the hero moves north and the camera follows
  const h0 = await hero(page);
  const hp = await page.evaluate(() => { const c = document.querySelector('[data-temple-canvas]').getBoundingClientRect(); return { x: c.width / 2, y: c.height * 0.45 }; });
  await page.mouse.move(hp.x, hp.y + 180); await page.mouse.down(); await page.mouse.move(hp.x, hp.y + 60, { steps: 6 }); await sleep(1500); await shot(A, '03-walking');
  const h1 = await hero(page);
  await page.mouse.up(); await sleep(600);
  check('(3) holding above the hero walks it forward (north, toward the rocket)', h1.z < h0.z - 1.0, `${h0.z.toFixed(2)} -> ${h1.z.toFixed(2)}`);

  // the stations: tap the label, the hero walks up, the sheet opens
  const stationFlow = async (id, sheetSel, n) => {
    const sel = sheetSel === 'invite' ? '[data-invite-sheet],[data-temple-sheet=note]' : sheetSel === 'mana' ? '[data-mana-history]' : `[data-temple-sheet=${sheetSel}]`;
    await page.evaluate((i) => window.__temple.world.teleport(0, 7), id); await sleep(900);
    const before = await hero(page);
    await page.click(`[data-temple-label=${id}]`);
    await sleep(900); const mid = await hero(page);
    await page.waitForSelector(sel, { timeout: 25000 });
    const after = await hero(page);
    check(`(3) ${id}: the tap sends the hero walking, the sheet opens on arrival`, Math.hypot(mid.x - before.x, mid.z - before.z) > 0.4 && Math.hypot(after.x - before.x, after.z - before.z) > 2, `${before.z.toFixed(1)} -> ${after.z.toFixed(1)}`);
    await sleep(900); await shot(A, `${n}-${id}-sheet`);
  };
  await stationFlow('invite', 'invite', '04');
  check('(3) invite: the existing invite sheet (link controls)', (await page.locator('[data-invite-sheet]').count()) === 1);
  await page.click('[data-cta=invite-make]').catch(() => {}); await sleep(1500); await shot(A, '04b-invite-link');
  check('(3) invite: a link can be made and its QR is drawn', (await page.locator('[data-invite-qr]').count()) === 1 && /\/join\//.test(await page.locator('[data-invite-link]').innerText().catch(() => '')));
  await page.click('[data-cta=invite-close]'); await sleep(400);
  check('(3) closing the invite sheet leaves the hall and the hero where they were', (await page.locator('[data-temple-sheet],[data-invite-sheet]').count()) === 0);
  await stationFlow('mana', 'mana', '05');
  await page.waitForSelector('[data-mana-row]', { timeout: 20000 }); await sleep(500);
  const manaTxt = await page.locator('[data-mana-history]').innerText();
  check('(3) mana: the existing mana history screen shows the balance and the rows (the invite gift)', /いまの マナ/.test(manaTxt) && (await page.locator('[data-mana-row]').count()) >= 1, manaTxt.replace(/\s+/g, ' ').slice(0, 120));
  await page.click('[data-cta=mana-close]'); await sleep(400);
  await stationFlow('rules', 'rules', '06');
  check('(3) rules: links to terms / privacy / notice / account', (await page.locator('[data-cta^=temple-rules-]').count()) === 4);
  await page.click('[data-cta=temple-sheet-close]'); await sleep(400);

  // the rocket: the hook is called and one soft line shows
  await page.evaluate(() => { window.__rocketHook = 0; window.__templeRocketHook = () => { window.__rocketHook++; }; window.__temple.world.teleport(0, -1.2); }); await sleep(1200);
  await page.evaluate(() => window.__temple.tap({ kind: 'rocket' })); await sleep(700); await shot(A, '07-rocket');
  check('(3) tapping the rocket calls the launch hook and shows one soft line', (await page.evaluate(() => window.__rocketHook)) === 1 && (await page.locator('[data-temple-rocket-note]').count()) === 1);
  // the numbers (renderer.info) in the middle of the hall
  await sleep(2500);
  const st = await stats(page);
  console.log('NUMBERS', JSON.stringify(st));
  writeFileSync(`${OUT}/numbers.json`, JSON.stringify(st, null, 1));
  check('(3) budgets: < 150 draw calls, < 300k triangles', st.draws < 150 && st.tris < 300000, `draws ${st.draws} tris ${st.tris} (software GL fps ${st.fps.toFixed(1)})`);
  check('(3) no horizontal overflow', !(await hScroll(page)));

  // exit to the plaza, and the plaza menu's way back
  await page.click('[data-temple-exit]'); await page.waitForURL('**/enter**', { timeout: 30000 });
  await page.waitForSelector('[data-moon3d][data-core="1"]', { timeout: 180000 }); await page.waitForFunction(() => !!window.__moon3d, null, { timeout: 180000 }); await hide(page); await sleep(2500);
  check('(3) 「つきへ もどる」 returns to the Moon plaza (/enter)', page.url().includes('/enter'));
  await shot(A, '08-plaza');
  await page.click('[data-nav-toggle]'); await sleep(400);
  check('(3) the plaza menu has the 「ほんぶへ」 entry', /ほんぶへ/.test(await page.locator('[data-nav=temple]').innerText()));
  await shot(A, '09-plaza-menu');
  await page.click('[data-nav=temple]'); await page.waitForURL('**/temple**', { timeout: 30000 }); await templeUp(A);
  check('(3) the plaza entry 「ほんぶへ」 arrives at the gate front (the default area)', page.url().includes('/temple') && (await page.getAttribute('[data-temple]', 'data-temple-area')) === 'gate');
  await closeCtx(A);

  // ---- (4) the other screen sizes
  for (const [w, h] of SIZES) {
    if (w === 390) continue;
    const S = await newCtx(`s${w}x${h}`, [w, h], false, session);
    await S.page.goto(`${WEB}/temple?core=1&area=hall&greet=0`, { waitUntil: 'load', timeout: 240000 }); await templeUp(S);
    await S.page.evaluate(() => window.__temple.world.setIntro(0.35)); await sleep(700); await shot(S, '00-swoop');
    await S.page.evaluate(() => window.__temple.world.skipIntro()); await sleep(1500);
    await shot(S, '01-arrival');
    check(`(4) ${w}x${h}: no horizontal overflow, labels and exit on screen`, !(await hScroll(S.page)) && (await S.page.evaluate(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const e = r('[data-temple-exit]'); return !!e && e.left >= 0 && e.top >= 0; })));
    await S.page.evaluate(() => window.__temple.world.teleport(0, 7)); await S.page.click('[data-temple-label=invite]'); await S.page.waitForSelector('[data-invite-sheet],[data-temple-sheet=note]', { timeout: 30000 }); await sleep(700); await shot(S, '02-invite');
    check(`(4) ${w}x${h}: the sheet fits (no scroll sideways)`, !(await hScroll(S.page)));
    await closeCtx(S);
  }

  // ---- (4a) the gate front: arrival, the straight path, the door -> the hall, the hall entrance -> back to the gate (video: plaza -> gate -> path -> door -> hall -> back out)
  {
    const G = await newCtx('tour', [390, 844], true, session);
    const gp = G.page;
    await gp.goto(`${WEB}/enter?core=1`, { waitUntil: 'load', timeout: 240000 });
    await gp.waitForSelector('[data-moon3d][data-core="1"]', { timeout: 180000 }); await gp.waitForFunction(() => !!window.__moon3d, null, { timeout: 180000 }); await hide(gp); await sleep(2500);
    await gp.click('[data-nav-toggle]'); await sleep(400); await gp.click('[data-nav=temple]');
    await gp.waitForURL('**/temple**', { timeout: 30000 }); await templeUp(G);
    const areaOf = () => gp.getAttribute('[data-temple]', 'data-temple-area');
    check('(4a) the plaza entry arrives at the gate front', (await areaOf()) === 'gate');
    await gp.evaluate(() => window.__temple.world.setIntro(0.2)); await sleep(1500); await shot(G, '10-gate-swoop');
    await gp.evaluate(() => window.__temple.world.skipIntro()); await sleep(1800); await shot(G, '11-gate-arrival');
    const gs = await stats(gp); console.log('NUMBERS gate', JSON.stringify(gs)); writeFileSync(`${OUT}/numbers-gate.json`, JSON.stringify(gs, null, 1));
    check('(4a) gate budgets: <= 45 draw calls, <= 80k triangles', gs.draws <= 45 && gs.tris <= 80000, `draws ${gs.draws} tris ${gs.tris}`);
    const g0 = await hero(gp);
    const hp2 = await gp.evaluate(() => { const c = document.querySelector('[data-temple-canvas]').getBoundingClientRect(); return { x: c.width / 2, y: c.height * 0.5 }; });
    await gp.mouse.move(hp2.x, hp2.y + 200); await gp.mouse.down(); await gp.mouse.move(hp2.x, hp2.y + 40, { steps: 6 });
    await sleep(6000); await shot(G, '12-path-walk');
    const g1 = await hero(gp);
    check('(4a) holding walks the hero up the path toward the gate', g1.z < g0.z - 3, `${g0.z.toFixed(1)} -> ${g1.z.toFixed(1)}`);
    // through the gate and on to the door: keep holding until the hall is up (the door is the exit)
    let seenThroughGate = false;
    for (let i = 0; i < 120 && (await areaOf()) === 'gate'; i++) { await sleep(500); const h = await hero(gp); if (h.z < -2.5 && !seenThroughGate) { seenThroughGate = true; await shot(G, '13-through-gate'); } if (h.z < -20 && i % 4 === 0) await shot(G, '14-near-door'); }
    await gp.mouse.up();
    check('(4a) the hero passes through the gate along the straight path', seenThroughGate);
    await gp.waitForFunction(() => document.querySelector('[data-temple]')?.getAttribute('data-temple-area') === 'hall' && document.querySelector('[data-temple]')?.getAttribute('data-temple-ready') === '1', null, { timeout: 60000 });
    await gp.waitForFunction(() => !!window.__temple?.world.stats().heroReady, null, { timeout: 60000 }); await sleep(1800); await shot(G, '15-hall-after-door');
    check('(4a) reaching the door fades into the hall (area hall, hero near the entrance)', (await areaOf()) === 'hall' && (await hero(gp)).z > 7);
    // back out: walk south through the hall entrance
    await gp.mouse.move(hp2.x, hp2.y - 60); await gp.mouse.down(); await gp.mouse.move(hp2.x, hp2.y + 220, { steps: 6 });
    for (let i = 0; i < 60 && (await areaOf()) === 'hall'; i++) await sleep(400);
    await gp.mouse.up();
    await gp.waitForFunction(() => document.querySelector('[data-temple]')?.getAttribute('data-temple-area') === 'gate' && document.querySelector('[data-temple]')?.getAttribute('data-temple-ready') === '1', null, { timeout: 60000 });
    await gp.waitForFunction(() => !!window.__temple?.world.stats().heroReady, null, { timeout: 60000 }); await sleep(1800); await shot(G, '16-back-at-the-door');
    check('(4a) walking out of the hall entrance arrives at the gate front, at the door', (await areaOf()) === 'gate' && (await hero(gp)).z < -24);
    check('(4a) no horizontal overflow at the gate', !(await hScroll(gp)));
    await closeCtx(G);
    for (const [w, h] of SIZES) {
      if (w === 390) continue;
      const S = await newCtx(`g${w}x${h}`, [w, h], false, session);
      await S.page.goto(`${WEB}/temple?core=1&area=gate${process.env.GATE_QS ?? ""}`, { waitUntil: 'load', timeout: 240000 }); await templeUp(S); await S.page.evaluate(() => window.__temple.world.skipIntro()); await sleep(1500);
      await shot(S, '01-gate'); check(`(4a) ${w}x${h}: gate front, no overflow`, !(await hScroll(S.page))); await closeCtx(S);
    }
    // the concept next to the 3D gate view
    const V2 = await newCtx('gview', [390, 844], false, session);
    await V2.page.goto(`${WEB}/temple?core=1&area=gate${process.env.GATE_QS ?? ""}`, { waitUntil: 'load', timeout: 240000 }); await templeUp(V2);
    await V2.page.evaluate(() => { const w = window.__temple.world; w.skipIntro(); w.cam.fov = 62; w.cam.updateProjectionMatrix(); w.debugCam([0, 3.4, 19], [0, 6.0, -10]); }); await sleep(1800);
    await V2.page.addStyleTag({ content: '[data-temple-exit]{display:none!important}' }); await shot(V2, 'gate-view'); await closeCtx(V2);
    const ROOT2 = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    execFileSync('python3', ['-c', `from PIL import Image\nc=Image.open('/root/.claude/uploads/794a7819-a302-59ed-8e14-86bdf35a73e4/b896a259-image.webp').convert('RGB');s=Image.open('${OUT}/shots/gview-gate-view.png').convert('RGB')\nH=1100\nc=c.resize((int(c.width*H/c.height),H));s=s.resize((int(s.width*H/s.height),H))\nout=Image.new('RGB',(c.width+s.width+30,H),(255,255,255));out.paste(c,(0,0));out.paste(s,(c.width+30,0));out.save('${OUT}/shots/compare-gate.png')`]);
    void ROOT2;
  }

  // ---- (4b) the concept side by side: the same hall seen from the entrance at eye height (a still-only camera, not a gameplay view), next to design/concepts/earth-temple/hq/hall.webp
  {
    const V = await newCtx('view', [390, 844], false, session);
    await V.page.goto(`${WEB}/temple?core=1&area=hall&greet=0`, { waitUntil: 'load', timeout: 240000 }); await templeUp(V);
    await V.page.evaluate(() => { const w = window.__temple.world; w.skipIntro(); w.cam.fov = 64; w.cam.updateProjectionMatrix(); w.debugCam([0, 2.3, 13.4], [0, 4.4, -12]); }); await sleep(1800);
    await V.page.addStyleTag({ content: '[data-temple-exit],[data-temple-label],[data-temple-bubble-wrap]{display:none!important}' });
    await shot(V, 'hall-view');
    await closeCtx(V);
    const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    execFileSync('python3', ['-c', `from PIL import Image\nc=Image.open('${ROOT}/design/concepts/earth-temple/hq/hall.webp').convert('RGB');s=Image.open('${OUT}/shots/view-hall-view.png').convert('RGB')\nH=1100\nc=c.resize((int(c.width*H/c.height),H));s=s.resize((int(s.width*H/s.height),H))\nout=Image.new('RGB',(c.width+s.width+30,H),(255,255,255));out.paste(c,(0,0));out.paste(s,(c.width+30,0));out.save('${OUT}/shots/compare-hall.png')`]);
    check('(4b) concept vs 3D contact sheet written', true);
  }

  // ---- (5) no WebGL: the calm still with the same three buttons
  const F = await newCtx('fallback', [390, 844], false, session);
  await F.page.goto(`${WEB}/temple?core=1&area=hall&nowebgl=1`, { waitUntil: 'load', timeout: 240000 }); await F.page.waitForSelector('[data-temple-fallback]', { timeout: 60000 }); await hide(F.page); await sleep(800); await shot(F, '01-fallback');
  check('(5) no WebGL: the still of the hall with the same three buttons and the exit', (await F.page.locator('[data-temple-station]').count()) === 3 && (await F.page.locator('[data-temple-exit]').count()) === 1);
  await F.page.click('[data-temple-station=rules]'); await F.page.waitForSelector('[data-temple-sheet=rules]'); await shot(F, '02-fallback-rules');
  check('(5) a button in the still opens the same sheet', true);
  await closeCtx(F);
} catch (e) {
  console.log('E2E ERROR', e);
  check('e2e ran to the end', false, String(e));
}
check('no page errors and no console errors (software GL noise and 404s of lab assets excluded)', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`);
process.exit(bad.length ? 1 : 0);
