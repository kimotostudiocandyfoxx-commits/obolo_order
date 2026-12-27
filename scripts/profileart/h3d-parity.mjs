// HUMAN 3D QA: 3D vs 2D recolour parity. Per region mean OKLab difference (dE x 100) between the 3D orthographic front render (h3d-shots.mjs ortho) and the 2D compositor (h3d-cmp2d.mjs par),
// regions of the 2D region map of the frozen base (design/concepts/moon/human-parts/base.region.png, eroded 5 px so both pictures are inside), same spec in both.
//   node scripts/profileart/h3d-parity.mjs <dir 2d> <dir 3d>      env: M3D_TOOLS
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { rgbToOklab } from '../profile/recolour-core.mjs';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [d2, d3] = process.argv.slice(2); const W = 1024, H = 1536;
const names = readFileSync(`${d2}/list.txt`, 'utf8').trim().split('\n');
const lab = (await sharp('design/concepts/moon/human-parts/base.region.png').removeAlpha().raw().toBuffer()); const L = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) L[i] = Math.round(lab[i * 3] / 16);
const GROUP = { robe: [1, 12], trim: [11], boot: [3], skin: [9], blush: [7] };
// erode each group by 5 px (square) so edges / outlines are out
const mask = {}; for (const [g, ids] of Object.entries(GROUP)) { const m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) if (ids.includes(L[i])) m[i] = 1; const e = new Uint8Array(W * H); const R = 5; for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) { let ok = 1; for (let dy = -R; dy <= R && ok; dy += 2) for (let dx = -R; dx <= R; dx += 2) if (!m[(y + dy) * W + x + dx]) { ok = 0; break; } e[y * W + x] = ok; } mask[g] = e; }
const raw = async (f) => (await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
const rows = {};
for (const n of names) {
  const a = await raw(`${d2}/2d-${n}.png`), b = await raw(`${d3}/3d-${n}.png`); const r = {};
  for (const g of Object.keys(GROUP)) { let n0 = 0, sa = [0, 0, 0], sb = [0, 0, 0], pix = 0;
    for (let i = 0; i < W * H; i++) { if (!mask[g][i]) continue; if (b[i * 3] > 240 && b[i * 3 + 1] < 40 && b[i * 3 + 2] > 240) continue; const qa = rgbToOklab(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]), qb = rgbToOklab(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]); for (let k = 0; k < 3; k++) { sa[k] += qa[k]; sb[k] += qb[k]; } pix += Math.hypot(qa[0] - qb[0], qa[1] - qb[1], qa[2] - qb[2]); n0++; }
    r[g] = n0 > 50 ? { dE: +(100 * Math.hypot(sa[0] / n0 - sb[0] / n0, sa[1] / n0 - sb[1] / n0, sa[2] / n0 - sb[2] / n0)).toFixed(2), px: n0, pixDE: +((100 * pix) / n0).toFixed(2) } : null; }
  rows[n] = r;
}
console.log(JSON.stringify(rows));
const sum = (pre) => { const o = {}; for (const g of Object.keys(GROUP)) { const v = names.filter((n) => n.startsWith(pre)).map((n) => rows[n][g]?.dE).filter((x) => x != null); o[g] = v.length ? { mean: +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2), max: Math.max(...v) } : null; } return o; };
console.log('SKIN TONES (12, sakura robe): ', JSON.stringify(sum('s'))); console.log('ROBE COLOURS (8, tone 5): ', JSON.stringify(sum('c-')));
