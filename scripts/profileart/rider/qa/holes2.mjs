// node holes2.mjs <port> <out.json> [forms] [animals] [variantsJson] [times=2,5.3,8] : the REAL renderer, rider alone on green, 4 views x flight times: enclosed green pixels (holes you look through) per animal / form / variant.
// Counted in the LOWER BODY band only (below the chest: rows from `band` of the rider's silhouette bbox), and in total.
import { createRequire } from 'node:module'; import { writeFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire('/tmp/claude-0/m3d-tools/')('sharp');
const [port, out, fm = 'jupiter,mercury', an = 'dog,cat,rabbit,sheep,wolf,deer,hamster,koala', vj = '{"cur":{}}', ts = '2,5.3,8'] = process.argv.slice(2); const V = JSON.parse(vj);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const W = 390, H = 844; const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/page.html?w=${W}&h=${H}&dsf=1&bg=%2300ff00`); await page.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 });
const isG = (d, i) => d[i * 3] < 30 && d[i * 3 + 1] > 225 && d[i * 3 + 2] < 30; const res = {};
for (const form of fm.split(',')) for (const a of an.split(',')) for (const [vl, over] of Object.entries(V)) { let tot = 0, low = 0, worst = 0, thigh = 0;
  await page.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, a, over]); await page.evaluate(() => window.__r.hideMount(true)); let tPrev = 0;
  for (const t of ts.split(',').map(Number)) { await page.evaluate(([t0, t1]) => { let tt = t0; while (tt < t1) { window.__r.flyStep(tt, 1 / 30, 1.6); tt += 1 / 30; } }, [tPrev, t]); tPrev = t;
    for (const yaw of [0, 40, 90, 180]) { await page.evaluate((yaw) => window.__r.draw({ yaw, pitch: 10, dist: 3.3, fov: 28, dy: -0.02 }, 1.6, true), yaw); const box = await page.evaluate(() => window.__r.legBox(0.07)); const { data } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const seen = new Uint8Array(W * H); const st = []; const push = (x, y) => { const i = y * W + x; if (!seen[i] && isG(data, i)) { seen[i] = 1; st.push(i); } }; for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); } for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
      while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; if (x > 0) push(x - 1, y); if (x < W - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < H - 1) push(x, y + 1); }
      let y0 = H, y1 = 0; for (let i = 0; i < W * H; i++) if (!isG(data, i)) { const y = (i / W) | 0; if (y < y0) y0 = y; if (y > y1) y1 = y; } const yb = y0 + (y1 - y0) * 0.55; let c = 0, cl = 0, ct = 0; for (let i = 0; i < W * H; i++) if (isG(data, i) && !seen[i]) { c++; const x = i % W, y = (i / W) | 0; if (y > yb) cl++; if (box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) ct++; } tot += c; low += cl; thigh += ct; worst = Math.max(worst, ct); } }
  res[`${form}/${a}/${vl}`] = { tot, low, thigh, worstThighView: worst }; console.log(form.padEnd(8), a.padEnd(8), vl.padEnd(10), 'enclosed px: total', tot, 'lower body', low, 'THIGH/KNEE box', thigh, 'worst view', worst); }
writeFileSync(out, JSON.stringify(res, null, 1)); await browser.close();
