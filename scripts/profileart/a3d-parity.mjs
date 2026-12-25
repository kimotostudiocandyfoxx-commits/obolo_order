// Parity checks for the 3D recolour (PROFILE-3D.md section 4).
//   node scripts/profileart/a3d-parity.mjs <animal> <dataDir> <uvdumpPrefix> <colour...>      env: M3D_TOOLS
//   (1) shader vs CPU: the shader's UV-space dump (harness uvdump) against a CPU evaluation of the SAME maths with the SAME soft masks (byte difference, covered texels)
//   (2) 3D vs 2D: region means (OKLab dE x100) of the 3D albedo recoloured vs the 2D base art recoloured by recolour-core (the owner-approved result), per region
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadAnimal, sharp, statsArray, tintsFor } from '../profile/io.mjs';
import { recolourPixels, regionTarget, rgbToOklab, oklabToRgb, TUNE } from '../profile/recolour-core.mjs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const [animal, dir, dumpPrefix, ...cols] = process.argv.slice(2);
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(`${dir}/${animal}.glb`);
const tex = await sharp(Buffer.from(doc.getRoot().listMaterials()[0].getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = tex.info.width, H = tex.info.height, TD = tex.data;
const mA = (await sharp(`${dir}/${animal}.maskA.png`).removeAlpha().raw().toBuffer()), mB = (await sharp(`${dir}/${animal}.maskB.png`).removeAlpha().raw().toBuffer()), mC = (await sharp(`${dir}/${animal}.maskC.png`).removeAlpha().raw().toBuffer());
const S = JSON.parse(readFileSync(`${dir}/${animal}.stats.json`, 'utf8')); const NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
const stats3 = NAMES.map((n) => (S.stats[n] ? { L: S.stats[n].L, C: S.stats[n].C, h: S.stats[n].h } : null));
const MW = Math.sqrt(mA.length / 3); // mask size (512 or 1024): bilinear like the GPU
const wOf = (o, k) => { const x = ((o % W) + 0.5) * MW / W - 0.5, y = (Math.floor(o / W) + 0.5) * MW / H - 0.5; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; let s = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = Math.min(MW - 1, Math.max(0, x0 + i)), yy = Math.min(MW - 1, Math.max(0, y0 + j)); const q = (yy * MW + xx) * 3; s += (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * (k <= 3 ? mA[q + k - 1] : k <= 6 ? mB[q + k - 4] : mC[q + k - 7]); } return s / 255; };
const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
function cpu(tints) { // same maths as the shader, per texel
  const out = new Uint8Array(W * H * 3);
  for (let o = 0; o < W * H; o++) {
    const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; out[o * 3] = r; out[o * 3 + 1] = g; out[o * 3 + 2] = b;
    let tot = 0; for (let k = 1; k < 9; k++) if (stats3[k] && tints[k]) tot += wOf(o, k); if (tot < 0.004) continue;
    const [L, a, bb] = rgbToOklab(r, g, b); let dL = 0, da = 0, db = 0, ws = 0;
    for (let k = 1; k < 9; k++) { if (!stats3[k] || !tints[k]) continue; const w0 = wOf(o, k); if (w0 < 0.004) continue; const ref = stats3[k]; const wk = w0 * smooth(ref.L - TUNE.outlineLo, ref.L - TUNE.outlineHi, L); if (wk <= 0) continue; const n = regionTarget(L, a, bb, ref, tints[k]); dL += wk * (n[0] - L); da += wk * (n[1] - a); db += wk * (n[2] - bb); ws += wk; }
    if (ws <= 0) continue; const nm = ws > 1 ? 1 / ws : 1; const rgb = oklabToRgb(L + dL * nm, a + da * nm, bb + db * nm); out[o * 3] = rgb[0]; out[o * 3 + 1] = rgb[1]; out[o * 3 + 2] = rgb[2];
  }
  return out;
}
const art = await loadAnimal(animal);
const lab3 = new Uint8Array(W * H); for (let o = 0; o < W * H; o++) { let best = 0, bw = 0.5; for (let k = 1; k < 9; k++) { const w = wOf(o, k); if (w > bw) { bw = w; best = k; } } lab3[o] = best; }
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;
const meanLab = (rgb, idx, ch) => { const m = [0, 0, 0]; let n = 0; for (const i of idx) { const q = rgbToOklab(rgb[i * ch], rgb[i * ch + 1], rgb[i * ch + 2]); m[0] += q[0]; m[1] += q[1]; m[2] += q[2]; n++; } return n ? m.map((v) => v / n) : null; };
const idx3 = {}, idx2 = {}; for (let o = 0; o < W * H; o++) if (lab3[o]) (idx3[lab3[o]] ??= []).push(o); for (let o = 0; o < art.w * art.h; o++) if (art.labels[o]) (idx2[art.labels[o]] ??= []).push(o);
const rows = [];
for (const c of cols) {
  const tints = tintsFor(animal, c); const c3 = cpu(tints);
  let line = { colour: c };
  if (dumpPrefix !== '-') { const sh = await sharp(`${dumpPrefix}-${c}.png`).removeAlpha().raw().toBuffer(); let sum = 0, max = 0, n = 0, over3 = 0; for (let o = 0; o < W * H; o++) { if (!lab3[o] && !(wOf(o, 1) || wOf(o, 2) || wOf(o, 3) || wOf(o, 4))) continue; for (let k = 0; k < 3; k++) { const d = Math.abs(sh[o * 3 + k] - c3[o * 3 + k]); sum += d; if (d > max) max = d; if (d > 3) over3++; n++; } } line.shaderVsCpu = { meanAbs: +(sum / n).toFixed(3), max, over3pct: +((100 * over3) / n).toFixed(3) }; }
  const out2 = recolourPixels(art.rgba, art.w, art.h, art.labels, statsArray(animal), tints);
  const per = {}; for (const k of Object.keys(idx3)) { const n = NAMES[k]; if (!idx2[k]) continue; const a3 = meanLab(c3, idx3[k], 3), a2 = meanLab(out2, idx2[k], 4); per[n] = +dE(a3, a2).toFixed(1); } line.dE3dVs2d = per; rows.push(line);
}
console.log(JSON.stringify(rows, null, 0));
