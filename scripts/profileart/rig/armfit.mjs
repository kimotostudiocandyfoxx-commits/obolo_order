// Measure the ARM JOINTS of a T / A-pose source mesh (processed by a3d-process.mjs: height 1, feet on y 0, centred, facing +z) and write them to rig/bindfits.json (mkfits.mjs turns them into fits.json `bind` + the hung standing arm).
//   node armfit.mjs <unskinned.glb> <fitname e.g. wolfT> [shoulderX=0.165] [--side L|R]      then: node mkfits.mjs
// Method: vertices outside the torso slab (|x - x0| > 0.26, 0.35 < y < 0.9, |z| < 0.3, the +x = animal-left arm) -> principal axis in the x-y plane = the arm line (T: horizontal, A: ~40 deg down); shoulder = the line at x = shoulderX,
// tip = the farthest vertex along the line, elbow / wrist at the wolf's segment ratios (0.482 / 0.226 / 0.292 of the length). The fit is a START: check it with qa/overlay.mjs on the real mesh before trusting the weights.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { readGlb } from './glb.mjs';
const [file, name, sx = '0.165'] = process.argv.slice(2).filter((x) => !x.startsWith('--')); const m = readGlb(file); const P = m.position; const n = P.length / 3; const SX = +sx;
const F = JSON.parse(readFileSync(new URL('./fits.json', import.meta.url))); const x0 = F[name]?.x0 ?? 0;
let pts = []; for (let i = 0; i < n; i++) { const x = P[i * 3] - x0, y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x > +(process.env.ARMFIT_X ?? 0.26) && y > +(process.env.ARMFIT_Y ?? 0.42) && y < 0.9 && Math.abs(z) < 0.3) pts.push([x, y, z]); }
if (pts.length < 30) throw new Error(`only ${pts.length} arm vertices outside the torso slab: is the mesh a T / A body of height 1?`);
let c, d; // trimmed PCA: 3 rounds, each drops the vertices > 0.07 from the current line (skirt hem, ears, tail leave the set)
for (let it = 0; it < 4; it++) {
  c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length); let sxx = 0, sxy = 0, syy = 0; for (const p of pts) { const a = p[0] - c[0], b = p[1] - c[1]; sxx += a * a; sxy += a * b; syy += b * b; }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); d = [Math.cos(th), Math.sin(th)]; if (d[0] < 0) d = [-d[0], -d[1]];
  if (it < 3) pts = pts.filter((p) => Math.abs((p[0] - c[0]) * d[1] - (p[1] - c[1]) * d[0]) < 0.07);
}
const t0 = (SX - c[0]) / d[0], sh = [SX, c[1] + d[1] * t0], z0 = c[2]; let tmax = 0; for (const p of pts) tmax = Math.max(tmax, (p[0] - sh[0]) * d[0] + (p[1] - sh[1]) * d[1]); const L = tmax;
const at = (f) => [+(sh[0] + d[0] * L * f).toFixed(4), +(sh[1] + d[1] * L * f).toFixed(4), +z0.toFixed(4)];
const arm = { shoulder: [SX, +sh[1].toFixed(4), +z0.toFixed(4)], elbow: at(0.482), wrist: at(0.708), tip: at(1) };
const out = new URL('./bindfits.json', import.meta.url); const cur = existsSync(out) ? JSON.parse(readFileSync(out)) : {}; cur[name] = arm; writeFileSync(out, JSON.stringify(cur, null, 1));
console.log(name, JSON.stringify(arm), `arm line ${((Math.atan2(d[0], -d[1]) * 180) / Math.PI).toFixed(1)} deg from the body (T = 90), length ${L.toFixed(3)}, ${pts.length} vertices`);
