/**
 * Pixel check for the numeral 8 on the for-sale coin (R131): the 8's ink bounding box centre must be within 1 % of the coin's centre.
 *   node scripts/screens/eight.mjs [baseUrl]      (a dev server must be running; default http://localhost:3000)
 * 1) /lab/cutin-gallery?mode=eight   every canvas renderer shares fillInkCentred: 5 faces x 4 sizes x 4 DPRs (window.__eightCheck)
 * 2) /lab/cutin-gallery?mode=sale    the DOM frame's coins ([data-testid=sale-eight-glyph]) read back at DPR 1 and 2
 * Exits 1 on a failure; run from the repo root.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('../../apps/web/node_modules/@playwright/test');
const base = process.argv[2] ?? 'http://localhost:3000', TOL = 0.01;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
await p.goto(`${base}/lab/cutin-gallery?mode=eight`, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__eightCheck, null, { timeout: 60000 });
const r = await p.evaluate(() => window.__eightCheck);
// 1 % of the coin, but never tighter than 1 device pixel (the bbox is quantised to whole pixels) of the measured bbox on a small canvas
const tolOf = (px) => Math.max(TOL, 1.01 / px);
r.worst = Math.max(...r.rows.map((x) => Math.max(Math.abs(x.dx), Math.abs(x.dy)) - tolOf(Math.ceil(x.size * x.dpr)) + TOL));
console.log(`canvas 8: worst offset ${(r.worst * 100).toFixed(2)} % over ${r.rows.length} cases (old centring: worst ${(r.oldWorst * 100).toFixed(2)} %)`);
if (r.worst > TOL) { bad++; console.log('  FAIL', r.rows.filter((x) => Math.max(Math.abs(x.dx), Math.abs(x.dy)) > tolOf(Math.ceil(x.size * x.dpr))).slice(0, 6)); }
for (const dpr of [1, 2]) {
  const q = await b.newPage({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: dpr });
  await q.goto(`${base}/lab/cutin-gallery?mode=sale`, { waitUntil: 'load', timeout: 240000 });
  await q.waitForSelector('[data-testid=sale-eight-glyph]', { timeout: 60000 });
  await q.waitForTimeout(2500);
  const res = await q.evaluate(() => [...document.querySelectorAll('canvas[data-testid=sale-eight-glyph]')].map((c) => {
    const g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 16) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return x1 < 0 ? null : { dx: ((x0 + x1 + 1) / 2 - w / 2) / w, dy: ((y0 + y1 + 1) / 2 - h / 2) / w, w };
  }));
  const worst = Math.max(...res.map((x) => (x ? Math.max(Math.abs(x.dx), Math.abs(x.dy)) - tolOf(x.w) + TOL : 9)));
  console.log(`DOM coin 8 @dpr${dpr}: ${res.length} coins, worst ${(worst * 100).toFixed(2)} %`, JSON.stringify(res));
  if (!res.length || worst > TOL) bad++;
  await q.close();
}
await b.close();
process.exit(bad ? 1 : 0);
