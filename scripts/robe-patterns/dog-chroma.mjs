// Dog robe chroma gain check (not shipped). For each animal x colour x robe: the shader's UV-space dump (harness uvdump, with the gain) vs a CPU evaluation of the same maths
// (byte difference over covered texels = parity) and the mean OKLCH chroma of the robe / trim texels (what the eye sees). node dog-chroma.mjs <out.json> [robes=classic,whitish,deep,midnight] [animals=dog,rabbit,cat]
// env: RP_PORT (8991), M3D_TOOLS (gltf-transform, sharp). The robe patterns with a hem gradient (ombre/deep/midnight) are dumped WITHOUT the hem (uvdump forces it off), so their robe = the top tint.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { rgbToOklab, oklabToRgb, regionTarget, TUNE } from '../profile/recolour-core.mjs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`);
const sharp = req('sharp'); const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const [out, robesS = 'classic,whitish,deep,midnight', animalsS = 'dog,rabbit,cat'] = process.argv.slice(2);
const DIR = new URL('../../apps/web/public/animal3d/', import.meta.url).pathname, PORT = process.env.RP_PORT ?? '8991';
const COLS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'ruri', 'fuji'], NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const res = [];
for (const animal of animalsS.split(',')) {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(`${DIR}${animal}.glb`);
  const tex = await sharp(Buffer.from(doc.getRoot().listMaterials()[0].getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = tex.info.width, H = tex.info.height, TD = tex.data;
  const [mA, mB, mC] = await Promise.all(['A', 'B', 'C'].map((m) => sharp(`${DIR}${animal}.mask${m}.png`).removeAlpha().raw().toBuffer()));
  const S = JSON.parse(readFileSync(`${DIR}${animal}.stats.json`, 'utf8')); const stats3 = NAMES.map((n) => (S.stats[n] ? { L: S.stats[n].L, C: S.stats[n].C, h: S.stats[n].h } : null));
  const MW = Math.sqrt(mA.length / 3);
  const wOf = (o, k) => { const x = ((o % W) + 0.5) * MW / W - 0.5, y = (Math.floor(o / W) + 0.5) * MW / H - 0.5; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; let s = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = Math.min(MW - 1, Math.max(0, x0 + i)), yy = Math.min(MW - 1, Math.max(0, y0 + j)); const q = (yy * MW + xx) * 3; s += (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * (k <= 3 ? mA[q + k - 1] : k <= 6 ? mB[q + k - 4] : mC[q + k - 7]); } return s / 255; };
  const cpu = (tints) => { const o8 = new Uint8Array(W * H * 3);
    for (let o = 0; o < W * H; o++) { const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; o8[o * 3] = r; o8[o * 3 + 1] = g; o8[o * 3 + 2] = b;
      let tot = 0; for (let k = 1; k < 9; k++) if (stats3[k] && tints[k]) tot += wOf(o, k); if (tot < 0.004) continue;
      const [L, a, bb] = rgbToOklab(r, g, b); let dL = 0, da = 0, db = 0, ws = 0;
      for (let k = 1; k < 9; k++) { if (!stats3[k] || !tints[k]) continue; const w0 = wOf(o, k); if (w0 < 0.004) continue; const ref = stats3[k]; const wk = w0 * smooth(ref.L - TUNE.outlineLo, ref.L - TUNE.outlineHi, L); if (wk <= 0) continue; const n = regionTarget(L, a, bb, ref, tints[k]); dL += wk * (n[0] - L); da += wk * (n[1] - a); db += wk * (n[2] - bb); ws += wk; }
      if (ws <= 0) continue; const nm = ws > 1 ? 1 / ws : 1; const rgb = oklabToRgb(L + dL * nm, a + da * nm, bb + db * nm); o8[o * 3] = rgb[0]; o8[o * 3 + 1] = rgb[1]; o8[o * 3 + 2] = rgb[2]; }
    return o8; };
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  await page.goto(`http://localhost:${PORT}/page.html?base=data&animal=${animal}&w=390&h=844&dsf=1`); await page.waitForFunction(() => window.__a3d?.ready, null, { timeout: 120000 });
  const robeIdx = [], trimIdx = []; for (let o = 0; o < W * H; o++) { if (wOf(o, 1) > 0.9) robeIdx.push(o); else if (wOf(o, 2) > 0.9) trimIdx.push(o); }
  const meanC = (rgb, idx) => { let s = 0, L = 0; for (const o of idx) { const q = rgbToOklab(rgb[o * 3], rgb[o * 3 + 1], rgb[o * 3 + 2]); s += Math.hypot(q[1], q[2]); L += q[0]; } return [+(s / idx.length).toFixed(4), +(L / idx.length).toFixed(3)]; };
  for (const robe of robesS.split(',')) for (const colour of COLS) {
    const row = { animal, colour, robe };
    for (const gain of [false, true]) {
      const tints = await page.evaluate(([c, r, g]) => window.__a3d.tintsJson(c, r, g), [colour, robe, gain]);
      const url = await page.evaluate(([c, r, g]) => window.__a3d.uvdump(c, r, g), [colour, robe, gain]);
      const sh = await sharp(Buffer.from(url.split(',')[1], 'base64')).removeAlpha().raw().toBuffer(); const c3 = cpu(tints);
      const tag = gain ? 'after' : 'before'; [row[tag + 'RobeCL'], row[tag + 'TrimCL']] = [meanC(sh, robeIdx), meanC(sh, trimIdx)];
      if (gain) { let max = 0, n = 0, over2 = 0; for (let o = 0; o < W * H; o++) { if (!(wOf(o, 1) || wOf(o, 2) || wOf(o, 3) || wOf(o, 4))) continue; for (let k = 0; k < 3; k++) { const d = Math.abs(sh[o * 3 + k] - c3[o * 3 + k]); if (d > max) max = d; if (d > 2) over2++; n++; } } row.parity = { max, over2, n }; }
    }
    res.push(row); console.log(JSON.stringify(row));
  }
  await page.context().close();
}
writeFileSync(out, JSON.stringify(res, null, 1)); await browser.close();
