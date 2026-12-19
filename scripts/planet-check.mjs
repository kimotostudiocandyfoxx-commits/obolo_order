#!/usr/bin/env node
/**
 * Planet conformance check (design/spec/planet-conformance.md): one planet (or all), the same way every time.
 *
 *   node scripts/planet-check.mjs --planet mercury [--base http://localhost:3417] [--no-scenes] [--screens] [--json out.json]
 *   node scripts/planet-check.mjs --planet all --no-scenes        (the data checks for every planet, no browser)
 *
 * 1. DATA: the pure checks of apps/web/lib/planet/conformance.ts (run through vitest: config completeness, frame, words, sale, no emoji).
 * 2. SCENES + PERF (needs the dev server at --base): the plaza at its default view on phone 390x844 and iPad 820x1180, the My-○○ room,
 *    an oshi room, Showtime and (when the planet has its explore scene) the sky / sea; draws and triangles against the budgets, page
 *    errors, live WebGL contexts (leaks), the debug handle's ready flag.
 * 3. --screens: the screen matrix (scripts/screens/run.mjs) on the planet's 5 scenes at the core sizes (clipping, overlaps, tap sizes).
 * Prints one pass / fail / warn / not built table. A planet still on Jupiter's borrowed world shows 'not built' for its strict items.
 * Exit code 1 when a hard item fails. Headless Chrome with software GL: fps means nothing; draws and triangles are exact.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'apps/web');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes('--' + k);
const PLANET = arg('planet', 'all');
const BASE = arg('base', 'http://localhost:3417');
const IDS = ['jupiter', 'saturn', 'mercury', 'venus', 'pluto', 'mars', 'uranus', 'neptune'];
const planets = PLANET === 'all' ? IDS : [PLANET];
if (planets.some((p) => !IDS.includes(p))) (console.error(`unknown planet: ${PLANET}`), process.exit(2));

/** the budgets (RULEBOOK R-PERF-04 + the 12/19 coordinator brief): draws, triangles */
const BUDGET = {
  'plaza-phone': [50, 65000],
  'plaza-ipad': [50, 65000],
  room: [40, 20000],
  oshiroom: [20, 20000],
  showtime: [60, 90000],
  // the sky / sea: 30 draws, 80k until real-device numbers (DECISIONS §6, 12/19)
  explore: [30, 80000],
};

// ---- 1. data checks ---------------------------------------------------------------------------------------------------------------
const tmp = path.join(os.tmpdir(), `planet-check-${process.pid}.json`);
const vt = spawnSync('npx', ['vitest', 'run', 'lib/planet/conformance.test.ts'], { cwd: WEB, env: { ...process.env, PLANET_CHECK_OUT: tmp }, encoding: 'utf8' });
if (!fs.existsSync(tmp)) (console.error(vt.stdout?.slice(-2000), vt.stderr?.slice(-2000)), process.exit(2));
const data = JSON.parse(fs.readFileSync(tmp, 'utf8'));
fs.rmSync(tmp, { force: true });
const rows = []; // { planet, area, item, status, detail }
for (const id of planets) for (const r of data[id].results) rows.push({ planet: id, area: r.area, item: `${r.id} ${r.title}`, status: r.status, detail: r.detail ?? '', rule: r.rule });

// ---- 2. scenes + perf -------------------------------------------------------------------------------------------------------------
async function scenes(id, built) {
  const { chromium } = await import(path.join(WEB, 'node_modules/@playwright/test/index.mjs'));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const L = `/lab/planet/${id}?debug=1&hint=off&q=hi&seed=7`;
  const cfgExplore = await (async () => {
    const p = await (await b.newContext()).newPage();
    try {
      await p.goto(BASE + L, { timeout: 120000 });
      return true;
    } catch {
      return null;
    } finally {
      await p.close();
    }
  })();
  if (cfgExplore === null) {
    await b.close();
    return [{ planet: id, area: 'scenes', item: 'scenes (dev server)', status: 'warn', detail: `not reachable at ${BASE}: data checks only` }];
  }
  const list = [
    ['plaza-phone', L, [390, 844], '__meadow', 11000],
    ['plaza-ipad', L, [820, 1180], '__meadow', 11000],
    ['room', `${L}&start=interior`, [390, 844], '__room', 9000],
    ['oshiroom', `${L}&start=oshitree&tree=ramen`, [390, 844], '__room', 9000],
    ['showtime', `${L}&start=showtime`, [390, 844], '__showStage', 12000],
    ['explore', `${L}&start=sky&explore=1`, [390, 844], '__sky', 10000],
  ];
  const out = [];
  for (const [name, url, [w, h], handle, settle] of list) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    // count WebGL contexts created and lost (a scene that leaks keeps creating contexts it never drops)
    await ctx.addInitScript(() => {
      window.__gl = { made: 0, lost: 0 };
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, o) {
        const c = orig.call(this, t, o);
        if (c && /webgl/.test(t) && !this.__glCounted) ((this.__glCounted = true), window.__gl.made++, this.addEventListener('webglcontextlost', () => window.__gl.lost++));
        return c;
      };
    });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
    try {
      await p.goto(BASE + url, { timeout: 180000 });
      await p.evaluate(() => { try { localStorage.setItem('meadow-hint-v1', '1'); } catch {} });
      if (handle) await p.waitForFunction((hd) => !!window[hd] && window[hd].ready !== false, handle, { timeout: 120000 }).catch(() => errs.push(`no ${handle} handle`));
      await p.waitForTimeout(settle);
      const m = await p.evaluate((hd) => {
        const hs = [window.__sky, window.__meadow, window.__room, window.__showStage].filter(Boolean);
        const h = (hd && window[hd]) || hs[0];
        const r = h?.renderer?.info?.render;
        return { calls: r?.calls ?? null, tris: r?.triangles ?? null, gl: window.__gl, scene: document.querySelector('[data-scene]')?.getAttribute('data-scene') ?? null };
      }, handle);
      const shot = path.join(ROOT, 'scripts/screens/out', `planet-${id}-${name}.png`);
      fs.mkdirSync(path.dirname(shot), { recursive: true });
      await p.screenshot({ path: shot });
      const [bd, bt] = BUDGET[name];
      const over = m.calls != null && (m.calls > bd || m.tris > bt);
      const alive = (m.gl?.made ?? 0) - (m.gl?.lost ?? 0);
      const status = errs.length ? (built ? 'fail' : 'warn') : m.calls == null ? 'warn' : over ? (built ? 'fail' : 'warn') : alive > 2 ? 'warn' : 'pass';
      out.push({ planet: id, area: 'scenes', item: `${name} (${w}x${h})`, status, detail: `${m.calls ?? '-'} draws / ${m.tris != null ? (m.tris / 1000).toFixed(1) + 'k' : '-'} tris (budget ${bd} / ${bt / 1000}k), gl alive ${alive}${errs.length ? ', errors: ' + errs.slice(0, 2).join(' | ') : ''}`, rule: 'R-PERF-04, R-PERF-02' });
    } catch (e) {
      out.push({ planet: id, area: 'scenes', item: name, status: built ? 'fail' : 'warn', detail: String(e).slice(0, 160), rule: 'R-PERF-04' });
    }
    await ctx.close();
  }
  await b.close();
  return out;
}

if (!flag('no-scenes'))
  for (const id of planets) {
    const built = data[id].built;
    if (PLANET === 'all' && !built) {
      rows.push({ planet: id, area: 'scenes', item: 'scenes + perf', status: 'not built', detail: 'borrows Jupiter\'s world' });
      continue;
    }
    rows.push(...(await scenes(id, built)));
  }

// ---- 3. screen matrix ----------------------------------------------------------------------------------------------------------------
if (flag('screens'))
  for (const id of planets) {
    const r = spawnSync('node', ['scripts/screens/run.mjs', '--base', BASE, '--planet', id, '--scenes', 'planet-plaza,planet-tap,planet-room,planet-oshiroom,planet-showtime', '--out', `scripts/screens/out/planet-${id}`], { cwd: ROOT, encoding: 'utf8' });
    rows.push({ planet: id, area: 'screens', item: 'screen matrix (7 core sizes x 5 scenes)', status: r.status === 0 ? 'pass' : data[id].built ? 'fail' : 'warn', detail: (r.stdout || '').trim().split('\n').slice(-1)[0] ?? '', rule: 'R-SCREEN-01/04' });
  }

// ---- table -------------------------------------------------------------------------------------------------------------------------
const mark = { pass: 'PASS', fail: 'FAIL', warn: 'WARN', 'not built': 'n/b ' };
const w0 = Math.max(...rows.map((r) => r.item.length), 10);
for (const id of planets) {
  const rs = rows.filter((r) => r.planet === id);
  console.log(`\n== ${id} (${data[id].built ? 'built' : 'not built: borrows Jupiter\'s world'}) ==`);
  for (const r of rs) console.log(`${mark[r.status]}  ${r.area.padEnd(7)} ${r.item.padEnd(w0)}  ${r.detail}`);
  const n = (s) => rs.filter((r) => r.status === s).length;
  console.log(`-- ${n('pass')} pass, ${n('fail')} fail, ${n('warn')} warn (owner review), ${n('not built')} not built`);
}
if (arg('json', '')) fs.writeFileSync(arg('json'), JSON.stringify(rows, null, 1));
process.exit(rows.some((r) => r.status === 'fail') ? 1 : 0);
