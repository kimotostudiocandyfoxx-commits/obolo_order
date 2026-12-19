#!/usr/bin/env node
/**
 * The automatic screen matrix (design/spec/screens.md): opens the key scenes at the screen classes (lib/screen/screenClass.ts SCREEN_SIZES), takes a
 * screenshot of each and runs automatic checks: clipped elements, overlapping HUD / buttons, tap targets under the class minimum, horizontal scroll,
 * console / page errors. Writes a contact sheet per scene (and an overall one) and a pass / fail summary; exit code 1 if anything fails.
 *
 *   node scripts/screens/run.mjs [--base http://localhost:3417] [--scenes meadow,tapcard] [--sizes phone,tv-1080 | core | all]
 *                                [--out scripts/screens/out] [--planet mercury]
 * The dev server must be running (cd apps/web && npx next dev -p 3417). Headless Chrome with software GL (the same flags as the other lab scripts).
 */
import { chromium } from '../../apps/web/node_modules/@playwright/test/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:3417');
const OUT = path.resolve(arg('out', 'scripts/screens/out'));
const SIZES_ALL = [
  ['phone-s', 360, 640], ['phone', 390, 844], ['phone-land', 844, 390], ['tablet', 820, 1180], ['tablet-land', 1180, 820],
  ['square-800', 800, 800], ['square-1024', 1024, 1024], ['desktop', 1440, 900], ['tv-1080', 1920, 1080], ['tv-4k', 3840, 2160],
];
const CORE = ['phone-s', 'phone', 'phone-land', 'tablet', 'square-800', 'desktop', 'tv-1080'];
const sizesArg = arg('sizes', 'core');
const SIZES = (sizesArg === 'all' ? SIZES_ALL : sizesArg === 'core' ? SIZES_ALL.filter((s) => CORE.includes(s[0])) : SIZES_ALL.filter((s) => sizesArg.split(',').includes(s[0])));
const TAP_MIN = (id) => (id.startsWith('tv') ? 64 : 40);

const J = '/lab/trip-jupiter?world=meadow&hint=off&debug=1';
/** a friend that is for sale (workNo % 12 in 2, 6, 9) or any friend, hero moved next to it, then tapped */
const tapFriend = (sale) => async (p) => {
  await p.evaluate((sale) => { const m = window.__meadow; const f = m.st.friends.find((f) => !f.taken && (!sale || [2, 6, 9].includes(((f.id * 5 + f.who) % 12 + 12) % 12))) ?? m.st.friends[0]; window.__target = f.id; m.st.x = f.x; m.st.z = f.z + 7; }, sale);
  // wait until the friend is really drawn (a big screen on software GL takes a while to bring the friends in): a tap on an empty spot
  // would land on whatever stands behind it (the sofa, a seat) and test the wrong thing
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(500); if (await p.evaluate(() => window.__meadow?.friendShown?.(window.__target) ?? true)) break; }
  await p.waitForTimeout(1000);
  const pos = await p.evaluate(() => { const m = window.__meadow; const f = m.st.friends.find((x) => x.id === window.__target); const v = new m.cam.position.constructor(f.x, f.y + 0.6, f.z).project(m.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(2500);
};
const SCENES = {
  meadow: { url: J, settle: 9000 },
  tapcard: { url: J, settle: 9000, act: tapFriend(false) },
  forsale: { url: J, settle: 9000, act: tapFriend(true) },
  sky: { url: J + '&start=sky', settle: 8000 },
  island: { url: J + '&start=ramen', settle: 8000 },
  room: { url: J + '&start=interior', settle: 8000 },
  oshi: { url: J + '&start=oshitree&tree=ramen', settle: 8000 },
  showtime: { url: J + '&start=showtime', settle: 6000, act: async (p) => { for (let i = 0; i < 30; i++) { await p.waitForTimeout(1000); if (await p.locator('[data-testid=show-author]').count()) break; } } },
  // the planet carousel (design/spec/planet-warp.md): opened as a tap on the sky planet does
  // Jupiter's start spot: the grown My Tree hides the sky planet, so the planet token shows under the map (planet-warp.md §3b)
  warptoken: { url: '/lab/planet/jupiter?debug=1&hint=off', settle: 11000 },
  // the same on the owner's usual URL (/lab/trip-jupiter?world=meadow): the warp host is mounted there too
  warptj: { url: J, settle: 9000, act: async (p) => { await p.evaluate(() => window.dispatchEvent(new CustomEvent('planet:skyTap'))); await p.waitForTimeout(900); } },
  warptokentj: { url: J, settle: 11000 },
  warp: { url: '/lab/planet/jupiter?debug=1&hint=off', settle: 9000, act: async (p) => { await p.evaluate(() => window.dispatchEvent(new CustomEvent('planet:skyTap'))); await p.waitForTimeout(900); } },
  // someone else's plaza as a guest (design/spec/visit-plaza.md): ミオ's マイジュピター / マイマーキュリー, arriving at the My-○○'s door
  visit: { url: J + '&plaza=mio', settle: 9000 },
  mercuryvisit: { url: '/lab/planet/mercury?debug=1&hint=off&plaza=mio', settle: 12000 },
  mercury: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 12000 },
  // Mercury's Showtime on the sofa (the reef behind, the jelly rider beside the record): the rider face check runs here too
  mercuryshow: { url: '/lab/planet/mercury?debug=1&hint=off&showhint=0&start=showtime', settle: 6000, act: async (p) => { for (let i = 0; i < 30; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => (window.__showStage?.riderLayout?.() ?? []).length > 0)) break; } await p.waitForTimeout(2500); } },
  // the Mercury plaza without its reef islands (My Island + 8 oshi islands hidden): the 'before' of the perf numbers
  mercurybare: { url: '/lab/planet/mercury?debug=1&hint=off&off=home', settle: 8000 },
  mercuryhome: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 8000, act: async (p) => { await p.evaluate(() => { const m = window.__meadow; m.st.x = 0; m.st.z = 12; }); await p.waitForTimeout(4000); } },
  mercurysale: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 9000, act: tapFriend(true) },
  mercurytap: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 9000, act: tapFriend(false) },
  mercuryroom: { url: '/lab/planet/mercury?debug=1&start=interior', settle: 8000 },
  mercuryoshiroom: { url: '/lab/planet/mercury?debug=1&start=oshitree&tree=kpop', settle: 8000 },
  // the Mercury reef from the plaza's south rim (the ring of oshi islands round My Island) and close to two oshi islands
  mercuryrim: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 8000, act: async (p) => { await p.evaluate(() => { const m = window.__meadow; m.st.x = 0; m.st.z = 36; }); await p.waitForTimeout(4000); } },
  mercuryoshi: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 8000, act: async (p) => { await p.evaluate(() => { const m = window.__meadow; m.st.x = 23; m.st.z = 19; }); await p.waitForTimeout(4000); } },
  mercuryoshi2: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 8000, act: async (p) => { await p.evaluate(() => { const m = window.__meadow; m.st.x = -23; m.st.z = 19; }); await p.waitForTimeout(4000); } },
  mercuryoshi3: { url: '/lab/planet/mercury?debug=1&hint=off', settle: 8000, act: async (p) => { await p.evaluate(() => { const m = window.__meadow; m.st.x = -9.6; m.st.z = -13.5; }); await p.waitForTimeout(4000); } },
};
// any planet (scripts/planet-check.mjs --screens): the same 5 scenes for the planet named by --planet, keys planet-<scene>
{
  const PL = arg('planet', '');
  if (PL) {
    const B = `/lab/planet/${PL}?debug=1&hint=off`;
    Object.assign(SCENES, {
      'planet-plaza': { url: B, settle: 12000 },
      'planet-tap': { url: B, settle: 9000, act: tapFriend(false) },
      'planet-room': { url: `/lab/planet/${PL}?debug=1&start=interior`, settle: 8000 },
      'planet-oshiroom': { url: `/lab/planet/${PL}?debug=1&start=oshitree&tree=ramen`, settle: 8000 },
      'planet-showtime': { url: `${B}&start=showtime`, settle: 6000, act: SCENES.showtime.act },
    });
  }
}
const sceneArg = arg('scenes', Object.keys(SCENES).filter((k) => !k.startsWith('mercury') && !k.startsWith('planet-')).join(','));
const SCENE_IDS = sceneArg.split(',').filter((k) => SCENES[k]);
if (arg('planet', '') && !process.argv.includes('--scenes')) SCENE_IDS.push('mercury');

/** runs in the page: the automatic checks */
const CHECKS = (tapMin) => {
  const vw = innerWidth, vh = innerHeight;
  const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return null; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? r : null; };
  const name = (el) => (el.getAttribute('data-testid') || el.getAttribute('aria-label') || el.id || el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '')).slice(0, 40);
  const items = [...document.querySelectorAll('button, [role=button], a[href], input, textarea, [data-meadow-pouch], [data-testid]')].map((el) => ({ el, r: vis(el), btn: el.matches('button, [role=button], a[href], input, textarea') })).filter((x) => x.r);
  const problems = [];
  for (const { el, r, btn } of items) {
    if (el.closest('[aria-hidden=true]') && !btn) continue;
    // clipped: the box leaves the viewport by more than 12 % of its size while its centre is inside
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx > 0 && cx < vw && cy > 0 && cy < vh) {
      const out = Math.max(0, -r.left) + Math.max(0, r.right - vw), outY = Math.max(0, -r.top) + Math.max(0, r.bottom - vh);
      if ((out > r.width * 0.12 && out > 6) || (outY > r.height * 0.12 && outY > 6)) problems.push({ k: 'clipped', n: name(el), d: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` });
    }
    // tap target: real buttons only, an on-screen one smaller than the class minimum (icons may be wrapped by a bigger hit area: only the button itself counts)
    if (btn && el.matches('button, [role=button]') && Math.min(r.width, r.height) < tapMin - 0.5 && cx > 0 && cx < vw && cy > 0 && cy < vh) problems.push({ k: 'tap<' + tapMin, n: name(el), d: `${Math.round(r.width)}x${Math.round(r.height)}` });
  }
  // overlap: buttons / HUD tokens that cover each other by more than 35 % of the smaller one
  const hud = items.filter((x) => x.btn || x.el.matches('[data-meadow-pouch]'));
  for (let i = 0; i < hud.length; i++) for (let j = i + 1; j < hud.length; j++) {
    const a = hud[i], b = hud[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const ox = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)), oy = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top));
    const ar = ox * oy, small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
    if (ar > small * 0.35) problems.push({ k: 'overlap', n: name(a.el) + ' x ' + name(b.el), d: `${Math.round(ar)}px2` });
  }
  if (document.documentElement.scrollWidth > vw + 1) problems.push({ k: 'hscroll', n: 'document', d: `${document.documentElement.scrollWidth} > ${vw}` });
  return problems;
};

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
for (const sid of SCENE_IDS) {
  const sc = SCENES[sid];
  for (const [id, w, h] of SIZES) {
    const errs = [];
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: !id.startsWith('tv') && !id.startsWith('desktop'), deviceScaleFactor: w > 1900 ? 0.5 : 1 });
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 160)));
    page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GL Driver|favicon|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)); });
    let status = 'ok';
    try {
      await page.goto(BASE + sc.url, { timeout: 180000 });
      await page.waitForTimeout(sc.settle);
      if (sc.act) await sc.act(page);
      const problems = await page.evaluate(CHECKS, TAP_MIN(id));
      // Showtime: the creator rider's face must not be covered by the title plate, the record / ring or the for-sale 8 disc (owner 12/19)
      const riders = await page.evaluate(() => window.__showStage?.riderLayout?.() ?? []).catch(() => []);
      // ... and a rider is only ever drawn at its resolved spot (no flash in odd places on a swipe): every traced frame of one showing
      // within 6 px of where it popped in, and on screen
      const tr = await page.evaluate(() => window.__showStage?.riderTrace?.() ?? []).catch(() => []);
      const first = new Map();
      for (const e of tr) {
        const k = `${e.slot}|${e.n}|${e.img}`;
        if (!first.has(k)) first.set(k, e);
        const f = first.get(k);
        if (Math.hypot(e.x - f.x, e.y - f.y) > 6 || e.x < 0 || e.y < 0 || e.x > w || e.y > h) { problems.push({ k: 'rider-stray', n: `slot ${e.slot}`, d: `${e.x},${e.y} vs ${f.x},${f.y}` }); break; }
      }
      for (const r of riders) if (r.covered > 0) problems.push({ k: 'rider-face-covered', n: `slot ${r.slot}`, d: `${Math.round(r.covered)}px2 at ${Math.round(r.face.x)},${Math.round(r.face.y)} ${Math.round(r.face.w)}x${Math.round(r.face.h)}` });
      // the 3D scene's cost (meadow scenes: draw calls and triangles of the last frame, RULEBOOK R-PERF-04)
      const perf = await page.evaluate(() => { const r = window.__meadow?.renderer; if (!r) return null; const i = r.info.render; return { calls: i.calls, tris: i.triangles, dpr: r.getPixelRatio() }; }).catch(() => null);
      const file = `${sid}-${id}.png`;
      await page.screenshot({ path: path.join(OUT, file) });
      results.push({ scene: sid, size: id, w, h, file, problems, errs, perf });
    } catch (e) {
      status = 'fail: ' + String(e.message).slice(0, 120);
      results.push({ scene: sid, size: id, w, h, file: null, problems: [], errs: [status] });
    }
    await page.close();
    const r = results[results.length - 1];
    console.log(`${sid.padEnd(9)} ${id.padEnd(12)} ${r.problems.length + r.errs.length === 0 ? 'PASS' : 'FAIL'}  ${r.perf ? `calls ${r.perf.calls} tris ${r.perf.tris} ` : ''}${[...r.problems.map((p) => `${p.k}:${p.n}`), ...r.errs].slice(0, 4).join(' | ')}`);
  }
}
// ---- contact sheets (an html page of the screenshots, rendered and saved as png) ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
for (const sid of [...SCENE_IDS, 'ALL']) {
  const rs = results.filter((r) => (sid === 'ALL' || r.scene === sid) && r.file);
  if (!rs.length) continue;
  const cell = (r) => `<figure style="margin:6px"><img src="${r.file}" style="height:${sid === 'ALL' ? 200 : 360}px;border:2px solid ${r.problems.length + r.errs.length ? '#d33' : '#3a3'};display:block"><figcaption style="font:12px sans-serif">${r.scene} ${r.size} ${r.problems.length + r.errs.length ? 'FAIL ' + (r.problems.length + r.errs.length) : 'PASS'}</figcaption></figure>`;
  fs.writeFileSync(path.join(OUT, `sheet-${sid}.html`), `<body style="margin:8px;background:#fff;display:flex;flex-wrap:wrap;align-items:flex-start">${rs.map(cell).join('')}</body>`);
  const pg = await browser.newPage({ viewport: { width: sid === 'ALL' ? 2400 : 2000, height: 600 } });
  await pg.goto('file://' + path.join(OUT, `sheet-${sid}.html`));
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: path.join(OUT, `sheet-${sid}.png`), fullPage: true });
  await pg.close();
}
await browser.close();
const bad = results.filter((r) => r.problems.length + r.errs.length);
const perfRows = results.filter((r) => r.perf).map((r) => `| ${r.scene} | ${r.size} | ${r.perf.calls} | ${r.perf.tris} |`);
const md = ['# Screen matrix', '', `${results.length} runs, ${results.length - bad.length} pass, ${bad.length} fail`, '', ...(perfRows.length ? ['| scene | size | draw calls | triangles |', '|---|---|---|---|', ...perfRows, ''] : []), ...bad.map((r) => `- **${r.scene} @ ${r.size}** (${r.w}x${r.h}): ${[...r.problems.map((p) => `${p.k} ${p.n} (${p.d})`), ...r.errs].join('; ')}`)].join('\n');
fs.writeFileSync(path.join(OUT, 'summary.md'), md + '\n');
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(results, null, 1));
console.log('\n' + md.split('\n').slice(0, 3).join(' '));
process.exit(bad.length ? 1 : 0);
