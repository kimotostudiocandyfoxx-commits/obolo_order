#!/usr/bin/env node
/**
 * The clean-text check (client 2026-12-10: "the blurred coloured glows behind the words are cut off with straight
 * lines — it must never show, for any text"). Renders /lab/text-clean (every skin × entrance, every display font ×
 * the emphasis looks, the SFX words and the art pack's lettering) at phone and iPad sizes, freezes all animations at
 * several instants (mid-entrance and settled) and scans the light AROUND the letters for hard straight cut-offs.
 *
 * How: each instant is shot twice — as is, and "glyphs only" (shadows, filters and the floor blob switched off with
 * !important, which beats the running keyframes). The glyph shot, grown by a few px, masks the letters themselves; in
 * the rest of each cell (the glow, the shadows, the reflection, the floor) we look along lines at -14°…14° (the words
 * tilt) and their 90° turns for a run of pixel pairs with a sharp step whose outer side is the flat test colour — a
 * soft glow fades out, a clipped one stops dead on a straight line. A run long enough is a cut and fails the check.
 * The art pack's lettering is checked by its image's border instead (a screened image whose border is not black shows
 * its rectangle).
 *
 *   node apps/web/scripts/text-clean-check.mjs [--base http://localhost:3000] [--quick] [--out dir]
 *
 * Needs the web app running (pnpm --filter web dev). Exit 1 on any cut, with the cells and where.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// the preinstalled Playwright (global / NODE_PATH) or a local one
const { chromium } = createRequire(import.meta.url)('playwright');

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const BASE = arg('--base', 'http://localhost:3000');
const QUICK = process.argv.includes('--quick');
const OUT = arg('--out', null);
const SKINS = ['plain', 'gold', 'chrome', 'neon', 'ice', 'fire', 'candy', 'ink', 'rune', 'stamp', 'marker', 'hand'];
const ALL_VIEWS = [{ name: 'phone', width: 390, height: 844 }, { name: 'ipad', width: 820, height: 1180 }];
// --views ipad (or phone,ipad): the full run of both sizes × every instant takes ~40 min; --quick is phone only
const VIEWS = ALL_VIEWS.filter((v) => (arg('--views', QUICK ? 'phone' : 'phone,ipad')).split(',').includes(v.name));
// (the entrances ease out hard: most of the motion is in the first ~60 ms)
const TIMES = QUICK ? [12, 35, 90, 3000] : [6, 15, 28, 45, 70, 110, 170, 260, 420, 3000];
// as is, and at the bottom of a scrolling log like the talk's (a scroll box clips: the words' light must fit inside)
const ONLY = arg('--only', null);
// a control run: extra CSS on every page (e.g. switch the fix off and see the check fail)
const INJECT = arg('--inject', null);
const PAGES = [...SKINS.flatMap((s) => [`set=ways&skin=${s}`, `set=looks&skin=${s}`, `set=ways&skin=${s}&log=1`, `set=looks&skin=${s}&log=1`]), 'set=sfx'].filter((q) => !ONLY || new RegExp(ONLY).test(q));

/** the "glyphs only" sheet: what is left is the letters' own ink (and the reflection of it) */
// (box-shadows stay: the stamp skin's hit badge is a hard-edged sticker on purpose; so do the shatter entrance's shards —
// hard copies of the word in its text-shadow for a few frames, letters by design)
const GLYPHS_ONLY = `.clTok:not(.cl-shatter), .clTok:not(.cl-shatter) *, .clTok *::after, .clTok *::before, .clSfx { text-shadow: none !important; } .clTok, .clTok *, .clSfx { filter: none !important; }
.clBox, .clW, .clG { filter: none !important; } .clFloor { visibility: hidden !important; }`;
/** never part of the check (hard by design: particles, ornaments, speed lines, the cells' labels) */
const ALWAYS_OFF = `.clParts, .clOrn, .clSpeed, .clBurst, .clGloom, [data-cell] > span:last-child { visibility: hidden !important; }`;

/** runs in the page: finds straight cut-offs in one cell. a/b are RGBA of the cell as is / glyphs only */
function scan(a, b, w, h, dpr, bg) {
  const N = w * h;
  const diff = (px, i) => Math.max(Math.abs(px[i * 4] - bg[0]), Math.abs(px[i * 4 + 1] - bg[1]), Math.abs(px[i * 4 + 2] - bg[2]));
  const D = new Float32Array(N);
  const ink = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    D[i] = diff(a, i);
    ink[i] = diff(b, i) > 14 ? 1 : 0;
  }
  // grow the glyph mask (a hard 0 3px 0 shadow or a stroke's antialias sits right by the letters)
  const R = Math.round(5 * dpr);
  const tmp = new Uint8Array(N);
  const mask = new Uint8Array(N);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++) if (ink[y * w + x]) last = x; else if (x - last <= R) tmp[y * w + x] = 1;
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) if (ink[y * w + x]) last = x; else if (last - x <= R) tmp[y * w + x] = 1;
    for (let x = 0; x < w; x++) if (ink[y * w + x]) tmp[y * w + x] = 1;
  }
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) if (tmp[y * w + x]) last = y; else if (y - last <= R) mask[y * w + x] = 1;
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) if (tmp[y * w + x]) last = y; else if (last - y <= R) mask[y * w + x] = 1;
    for (let y = 0; y < h; y++) if (tmp[y * w + x]) mask[y * w + x] = 1;
  }
  const at = (x, y) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= w || yi >= h) return -1;
    return yi * w + xi;
  };
  const MINRUN = Math.round(14 * dpr);
  const STEP = 14; // the step across the edge (0–255, max channel) over ~2 css px
  const FLAT = 5; // the outer side is the flat test colour
  const d = 1.2 * dpr;
  // candidates: lit pixels outside the letters with the flat colour close by (a clipped glow's last lit row)
  const cand = [];
  const r3 = Math.round(3 * d);
  for (let y = r3; y < h - r3; y++)
    for (let x = r3; x < w - r3; x++) {
      const i = y * w + x;
      if (mask[i] || D[i] < STEP) continue;
      if (D[i - r3] <= FLAT || D[i + r3] <= FLAT || D[i - r3 * w] <= FLAT || D[i + r3 * w] <= FLAT) cand.push(x, y);
    }
  let worst = null;
  if (cand.length / 2 < MINRUN) return null;
  for (let deg = -14; deg <= 14; deg += 2) {
    for (const turn of [0, 90]) {
      const th = ((deg + turn) * Math.PI) / 180;
      const ux = Math.cos(th), uy = Math.sin(th);
      const nx = -uy, ny = ux;
      // each candidate on its line across the cell (o) at its place along it (s); an edge is a run of consecutive s
      const lines = new Map();
      for (let k = 0; k < cand.length; k += 2) {
        const x = cand[k], y = cand[k + 1];
        // the edge pixel pair straddles the candidate: test both sides
        for (const side of [1, -1]) {
          const ox = x + nx * side * d, oy = y + ny * side * d; // a point just outside the lit pixel, across the line
          const io = at(ox, oy), ifar = at(x + nx * side * 3 * d, y + ny * side * 3 * d), iin = at(x - nx * side * d, y - ny * side * d);
          if (io < 0 || ifar < 0 || iin < 0 || mask[io] || mask[ifar] || mask[iin]) continue;
          if (D[io] <= FLAT && D[ifar] <= FLAT && D[iin] - D[io] >= STEP) {
            const o = Math.round(x * nx + y * ny) * 2 + (side > 0 ? 1 : 0);
            const s = Math.round(x * ux + y * uy);
            let arr = lines.get(o);
            if (!arr) lines.set(o, (arr = new Set()));
            arr.add(s);
          }
        }
      }
      for (const [, set] of lines) {
        if (set.size < MINRUN) continue;
        const ss = [...set].sort((p, q) => p - q);
        let run = 1, start = ss[0];
        for (let k = 1; k <= ss.length; k++) {
          if (k < ss.length && ss[k] - ss[k - 1] <= 1) run++;
          else {
            if (run >= MINRUN && (!worst || run > worst.run)) worst = { run, x: start * ux, y: start * uy, s: start, deg: deg + turn };
            if (k < ss.length) (run = 1), (start = ss[k]);
          }
        }
      }
    }
  }
  if (worst) {
    // where: the first candidate of the run
    for (let k = 0; k < cand.length; k += 2) {
      const th = (worst.deg * Math.PI) / 180;
      if (Math.round(cand[k] * Math.cos(th) + cand[k + 1] * Math.sin(th)) === worst.s) {
        worst.x = cand[k];
        worst.y = cand[k + 1];
        break;
      }
    }
  }
  return worst && { ...worst, run: Math.round(worst.run / dpr), x: Math.round(worst.x / dpr), y: Math.round(worst.y / dpr) };
}

/** runs in the page: a screened lettering image must fade to black at its border (else its rectangle shows) */
async function letterEdges() {
  const out = [];
  for (const cell of document.querySelectorAll('[data-letter="magic"]')) {
    const img = cell.querySelector('img');
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let max = 0;
    for (let x = 0; x < c.width; x++)
      for (const y of [0, 1, c.height - 2, c.height - 1]) {
        const i = (y * c.width + x) * 4;
        max = Math.max(max, data[i], data[i + 1], data[i + 2]);
      }
    for (let y = 0; y < c.height; y++)
      for (const x of [0, 1, c.width - 2, c.width - 1]) {
        const i = (y * c.width + x) * 4;
        max = Math.max(max, data[i], data[i + 1], data[i + 2]);
      }
    if (max > 2) out.push({ cell: cell.dataset.cell, border: max });
  }
  return out;
}

const b = await chromium.launch();
const fails = [];
let cellsChecked = 0;
if (OUT) mkdirSync(OUT, { recursive: true });
for (const view of VIEWS) {
  const ctx = await b.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  // every animation starts paused at 0 and stays (a finished CSS animation drops out of getAnimations(), so it could not
  // be rewound): each instant is then set by hand
  await ctx.addInitScript(() =>
    document.addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = '*, *::before, *::after { animation-play-state: paused !important; }';
      document.head.appendChild(s);
    }),
  );
  const page = await ctx.newPage();
  for (const q of PAGES) {
    await page.goto(`${BASE}/lab/text-clean?${q}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-cell]', { state: 'attached', timeout: 90000 });
    const t0 = Date.now();
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: ALWAYS_OFF + (INJECT ?? '') });
    await page.waitForTimeout(300);
    if (q === 'set=sfx' && view.name === 'phone') for (const f of await page.evaluate(letterEdges)) fails.push({ view: view.name, at: '-', ...f, why: 'lettering border not black' });
    const cells = await page.$$eval('[data-cell]:not([data-letter])', (els) => els.map((e) => ({ id: e.dataset.cell, r: (({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width, height }))(e.getBoundingClientRect()) })));
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: view.width, height: Math.min(H, 16000) });
    const isLog = q.includes('log=1');
    if (isLog)
      // the log follows the newest line to its end (TalkLog toEnd), measured on the settled words
      await page.evaluate(() => {
        document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 3000; });
        document.querySelectorAll('[data-log]').forEach((el) => el.scrollTo({ top: el.scrollHeight }));
      });
    const logs = isLog ? await page.$$eval('[data-cell] [data-log]', (els) => els.map((e) => ({ id: e.closest('[data-cell]').dataset.cell, r: (({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width, height }))(e.getBoundingClientRect()) }))) : [];
    for (const t of TIMES) {
      await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), t);
      await page.waitForTimeout(60);
      if (isLog) {
        // a scroll box (and the log's fade mask) cuts what paints past its edge: let it paint, and nothing of a word may land below the log
        // (a box that stops scrolling forgets its scroll: hold the content where the scroll had it)
        await page.evaluate(() => document.querySelectorAll("[data-log]").forEach((el) => (el.firstElementChild.style.transform = `translateY(${-el.scrollTop}px)`)));
        const open = await page.addStyleTag({ content: "[data-log] { overflow: visible !important; -webkit-mask-image: none !important; mask-image: none !important; }" });
        await page.waitForTimeout(30);
        const shotC = await page.screenshot({ fullPage: true });
        await open.evaluate((n) => n.remove());
        await page.evaluate(() => document.querySelectorAll("[data-log]").forEach((el) => (el.firstElementChild.style.transform = "")));
        const spills = await page.evaluate(
          async ({ c64, logs }) => {
            const im = new Image();
            im.src = `data:image/png;base64,${c64}`;
            await im.decode();
            const c = document.createElement('canvas');
            c.width = im.width;
            c.height = im.height;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(im, 0, 0);
            const out = [];
            for (const l of logs) {
              const x = Math.round(l.r.x), y = Math.round(l.r.y + l.r.height) + 1, w = Math.round(l.r.width), h = 60;
              if (y + h > c.height) continue;
              const { data } = g.getImageData(x, y, w, h);
              let far = -1, worst = 0;
              for (let row = 0; row < h; row++)
                for (let col = 0; col < w; col++) {
                  const i = (row * w + col) * 4;
                  const d = Math.max(Math.abs(data[i] - 0x1d), Math.abs(data[i + 1] - 0x21), Math.abs(data[i + 2] - 0x48));
                  if (d > 16) (far = row), (worst = Math.max(worst, d)); // (a 6% haze is no visible cut)
                }
              if (far >= 0) out.push({ cell: l.id, why: `paints ${far + 1}px past the log's edge (cut there), ${worst}/255`, ax: x + w / 2, ay: y });
            }
            return out;
          },
          { c64: shotC.toString('base64'), logs },
        );
        for (const s of spills) fails.push({ view: view.name, at: t, ...s });
      }
      const shotA = await page.screenshot({ fullPage: true });
      const tag = await page.addStyleTag({ content: GLYPHS_ONLY });
      await page.waitForTimeout(30);
      const shotB = await page.screenshot({ fullPage: true });
      await tag.evaluate((n) => n.remove());
      const found = await page.evaluate(
        async ({ a64, b64, cells, scanSrc }) => {
          const scanFn = new Function(`return (${scanSrc})`)();
          const load = async (s) => {
            const im = new Image();
            im.src = `data:image/png;base64,${s}`;
            await im.decode();
            const c = document.createElement('canvas');
            c.width = im.width;
            c.height = im.height;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(im, 0, 0);
            return g;
          };
          const ga = await load(a64), gb = await load(b64);
          const bg = [0x1d, 0x21, 0x48];
          const out = [];
          for (const c of cells) {
            const x = Math.max(0, Math.round(c.r.x)), y = Math.max(0, Math.round(c.r.y));
            const w = Math.min(ga.canvas.width - x, Math.round(c.r.width)), h = Math.min(ga.canvas.height - y, Math.round(c.r.height));
            if (w < 8 || h < 8) continue;
            const r = scanFn(ga.getImageData(x, y, w, h).data, gb.getImageData(x, y, w, h).data, w, h, 1, bg);
            if (r) out.push({ cell: c.id, ...r, ax: x + r.x, ay: y + r.y });
          }
          return out;
        },
        { a64: shotA.toString('base64'), b64: shotB.toString('base64'), cells, scanSrc: scan.toString() },
      );
      cellsChecked += cells.length;
      for (const f of found) {
        fails.push({ view: view.name, at: t, ...f });
        if (OUT) {
          const name = `${view.name}-${t}-${f.cell.replace(/[^\w·-]+/g, '_')}.png`;
          await page.screenshot({ path: join(OUT, name), fullPage: true, clip: { x: Math.max(0, f.ax - 90), y: Math.max(0, f.ay - 60), width: 180, height: 120 } });
        }
      }
    }
    await page.setViewportSize({ width: view.width, height: view.height });
    if (process.env.TC_LOG) console.error(`${view.name} ${q} ${Date.now() - t0}ms, ${fails.length} so far`);
  }
  await ctx.close();
}
await b.close();
if (OUT) writeFileSync(join(OUT, 'fails.json'), JSON.stringify(fails, null, 1));
if (fails.length) {
  console.log(`text-clean: ${fails.length} cut(s) in ${cellsChecked} cell shots`);
  for (const f of fails.slice(0, 60)) console.log(`  ${f.view} t=${f.at} ${f.cell} ${f.why ?? `run ${f.run}px at ${f.x},${f.y} (${f.deg}°)`}${f.border ? ` border ${f.border}` : ''}`);
  process.exit(1);
}
console.log(`text-clean: 0 cuts in ${cellsChecked} cell shots`);
