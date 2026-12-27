// Measures where the two sunglasses lenses of each 3D animal really are, from the harness render (what the owner sees), and writes scripts/profileart/a3d-lenses.json (PROFILE-3D.md section 7e).
//   node scripts/profileart/a3d-lenses.mjs [animal,animal..]    env: M3D_TOOLS (sharp), A3D_PORT (harness server, default 8931)
// Why: a3d-looks.mjs used to take the lens centres from the near-black glass texels of the albedo; the glass has a lighter glint (mostly on the left lens) and on fur-dark animals the fur passes the threshold, so the centres were
// off by up to 0.02 model units (30 px of the 2D art) and the two sides by different amounts: brows / lashes / swirls were not mirror images. The render is unambiguous: yaw 0, no look, the dark glass components
// (r + g + b < 200) of the head close-up (camera dist 4.6, fov 10.5, looking at y 0.78), bounding-box centres. Values are "screen units" at the z = 0 plane (a3d-looks.mjs scales them by (dist - z) / dist with the lens depth z).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const nreq = createRequire('/opt/node-tools/'); const { chromium } = nreq('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const PORT = process.env.A3D_PORT ?? '8931', VW = 390, VH = 560, DSF = 3, DIST = 4.6, FOV = 10.5, CY = 0.78;
const FILE = new URL('./a3d-lenses.json', import.meta.url).pathname; const out = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const animals = process.argv[2] ? process.argv[2].split(',') : ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];
const ppu = VH / (2 * DIST * Math.tan((FOV * Math.PI) / 360)); // pixels (CSS) per model unit at z = 0
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
for (const a of animals) {
  const page = await (await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DSF })).newPage();
  await page.goto(`http://localhost:${PORT}/page.html?base=data&animal=${a}&w=${VW}&h=${VH}&dsf=${DSF}`); await page.waitForFunction(() => window.__a3d?.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__a3d.show('sakura', 0, { dist: 4.6, fov: 10.5, y: 0.78, x: 0, look: null }));
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); await page.context().close();
  const W = info.width, H = info.height, m = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) m[o] = data[o * 3] + data[o * 3 + 1] + data[o * 3 + 2] < 200 ? 1 : 0;
  const seen = new Uint8Array(W * H), comps = []; for (let s = 0; s < W * H; s++) { if (!m[s] || seen[s]) continue; const st = [s], mem = []; seen[s] = 1; while (st.length) { const o = st.pop(); mem.push(o); const x = o % W, y = (o / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (m[q] && !seen[q]) { seen[q] = 1; st.push(q); } } } if (mem.length > 400) comps.push(mem); }
  comps.sort((p, q) => q.length - p.length); const L = comps.slice(0, 2).map((c) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const o of c) { const x = o % W, y = (o / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x: ((x0 + x1) / 2 / DSF - VW / 2) / ppu, y: CY + (VH / 2 - (y0 + y1) / 2 / DSF) / ppu, w: (x1 - x0) / DSF / ppu, h: (y1 - y0) / DSF / ppu }; }).sort((p, q) => p.x - q.x);
  if (L.length !== 2) throw new Error(`${a}: found ${L.length} lenses`);
  out[a] = { L: [+L[0].x.toFixed(4), +L[0].y.toFixed(4)], R: [+L[1].x.toFixed(4), +L[1].y.toFixed(4)], size: [+((L[0].w + L[1].w) / 2).toFixed(4), +((L[0].h + L[1].h) / 2).toFixed(4)] }; console.log(a, JSON.stringify(out[a]));
}
await browser.close(); writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n');
