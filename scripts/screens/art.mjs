/**
 * Idle art === card art (R131, owner: "on Mercury the jacket shown on the idle frame differs from the jacket in the card that opens on tap").
 *   node scripts/screens/art.mjs [baseUrl] [planet=mercury|jupiter] [taps=30]      (a dev server must be running; run from the repo root)
 * Walks the plaza (so friends stream in / out), taps N different friends and for each compares the picture the IDLE FRAME shows (read back from the idle
 * atlas cell through window.__idleArt) with the picture of the CARD that opens (the <img> in the winged frame): same file, and the same pixels
 * (mean abs difference of the picture area, 48 px). Exits 1 when any pair differs.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('../../apps/web/node_modules/@playwright/test');
const base = process.argv[2] ?? 'http://localhost:3000', planet = process.argv[3] ?? 'mercury', N = +(process.argv[4] ?? 30);
const url = planet === 'jupiter' ? '/lab/trip-jupiter?world=meadow&hint=off&debug=1' : `/lab/planet/${planet}?debug=1`;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 820, height: 1180 } });
await p.goto(base + url, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__meadow && window.__idleArt, null, { timeout: 120000 });
await p.waitForTimeout(8000);
const sofa = [5.14, 1.67];
const ids = await p.evaluate((sofa) => window.__meadow.st.friends.filter((f) => !f.taken && !f.owner && Math.hypot(f.x - sofa[0], f.z - sofa[1]) > 12).map((f) => [f.id, f.who]), sofa);
const bad = [], rows = [];
for (const [id, who] of ids.slice(0, N)) {
  if (!(await p.waitForFunction(() => window.__meadow && window.__idleArt, null, { timeout: 40000 }).then(() => true, () => false))) { rows.push({ id, note: 'scene gone' }); console.log('  scene gone before friend', id, 'url', p.url(), 'body', (await p.evaluate(() => document.body.innerText.slice(0, 80)).catch(() => ''))); break; }
  // walk next to the friend (it streams in), wait for the camera, then tap it
  await p.evaluate(([id]) => { const m = window.__meadow, f = m.st.friends.find((x) => x.id === id); m.st.x = f.x; m.st.z = f.z + 3.5; }, [id]);
  await p.waitForTimeout(3500);
  const pos = await p.evaluate(([id]) => {
    const m = window.__meadow, f = m.st.friends.find((x) => x.id === id);
    if (!f || f.taken) return null;
    const v = { x: f.x, y: f.y + 0.2, z: f.z }, c = m.cam, e = c.matrixWorldInverse.elements, pm = c.projectionMatrix.elements;
    const X = e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], Y = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13], Z = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14];
    const cx = pm[0] * X + pm[4] * Y + pm[8] * Z + pm[12], cy = pm[1] * X + pm[5] * Y + pm[9] * Z + pm[13], cw = pm[3] * X + pm[7] * Y + pm[11] * Z + pm[15];
    return { x: ((cx / cw) * 0.5 + 0.5) * innerWidth, y: (0.5 - (cy / cw) * 0.5) * innerHeight, cell: window.__idleArt.cellOf(f.id, f.who) };
  }, [id]);
  if (!pos) continue;
  await p.mouse.click(pos.x, pos.y);
  let src = null;
  for (let k = 0; k < 24 && !src; k++) {
    await p.waitForTimeout(500);
    src = await p.evaluate(() => document.querySelector('[data-testid=winged-frame] img[src*="/planets/cast/"]')?.src ?? null);
    if (!src) await p.mouse.click(pos.x, pos.y).catch(() => undefined);
  }
  if (!src) { rows.push({ id, note: 'no card' }); continue; }
  await p.waitForFunction(() => window.__idleArt, null, { timeout: 30000 }).catch(() => undefined);
  const r = await p.evaluate(async ([src, cell]) => {
    if (!window.__idleArt) return { idleSrc: null, cardSrc: new URL(src).pathname, diff: 999, note: 'no idle handle' };
    const idleSrc = window.__idleArt.srcOfCell(cell);
    const crop = window.__idleArt.crop(cell);
    const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = s; });
    const [a, c] = await Promise.all([load(src), load(crop)]);
    const cv = document.createElement('canvas'); cv.width = cv.height = 48; const g = cv.getContext('2d', { willReadFrequently: true });
    // the card's picture hole, drawn the way the frame does (cover, or contain at 70.7 % on the label colour), then the central 56 % of it
    const el = document.querySelector('[data-testid=winged-frame] img[src*="/planets/cast/"]'), contain = el.style.objectFit === 'contain';
    const H = 200, hc = document.createElement('canvas'); hc.width = hc.height = H; const hg = hc.getContext('2d');
    const w = a.naturalWidth, h = a.naturalHeight;
    if (contain) { const S = H * 0.707, k = Math.min(S / w, S / h); hg.fillStyle = '#fff0e6'; hg.fillRect(0, 0, H, H); hg.drawImage(a, (H - w * k) / 2, (H - h * k) / 2, w * k, h * k); }
    else { const k = Math.max(H / w, H / h); hg.drawImage(a, (H - w * k) / 2, (H - h * k) / 2, w * k, h * k); }
    const cs = H * 0.56; g.drawImage(hc, (H - cs) / 2, (H - cs) / 2, cs, cs, 0, 0, 48, 48);
    const d1 = g.getImageData(0, 0, 48, 48).data; g.clearRect(0, 0, 48, 48); g.drawImage(c, 0, 0);
    const d2 = g.getImageData(0, 0, 48, 48).data;
    let diff = 0, n = 0; for (let i = 0; i < d1.length; i += 4) for (let k = 0; k < 3; k++) { diff += Math.abs(d1[i + k] - d2[i + k]); n++; }
    return { idleSrc: idleSrc && new URL(idleSrc).pathname, cardSrc: new URL(src).pathname, diff: diff / n };
  }, [src, pos.cell % 12]);
  rows.push({ id, who, cell: pos.cell, ...r });
  if (r.idleSrc !== r.cardSrc || r.diff > 28) bad.push({ id, who, cell: pos.cell, ...r });
  // the card closes itself (auto-keep beat); wait until it is gone
  for (let k = 0; k < 20 && (await p.evaluate(() => !!document.querySelector('[data-testid=winged-frame]'))); k++) await p.waitForTimeout(500);
  await p.waitForTimeout(800);
}
for (const r of rows) console.log("  ", JSON.stringify(r));
console.log(`${planet}: ${rows.length} taps, ${rows.filter((r) => r.cardSrc).length} cards compared, ${bad.length} mismatches`);
for (const x of bad.slice(0, 8)) console.log('  MISMATCH', JSON.stringify(x));
await b.close();
process.exit(bad.length ? 1 : 0);
