// Measure the ARM JOINTS of a T / A-pose source mesh (processed by a3d-process.mjs: height 1, feet on y 0, centred, facing +z) and write them to rig/bindfits.json (mkfits.mjs turns them into fits.json `bind` + the hung standing arm).
//   node armfit.mjs <unskinned.glb> <fitname e.g. wolfT> [shoulderX=0.165] [--side L|R]      then: node mkfits.mjs
// Method: vertices outside the torso slab (|x - x0| > 0.26, 0.35 < y < 0.9, |z| < 0.3, the +x = animal-left arm) -> principal axis in the x-y plane = the arm line (T: horizontal, A: ~40 deg down); shoulder = the line at x = shoulderX,
// tip = the farthest vertex along the line, elbow / wrist at the wolf's segment ratios (0.482 / 0.226 / 0.292 of the length). The fit is a START: check it with qa/overlay.mjs on the real mesh before trusting the weights.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { readGlb } from './glb.mjs';
const [file, name, sx = '0.165'] = process.argv.slice(2).filter((x) => !x.startsWith('--')); const m = readGlb(file); const P = m.position; const n = P.length / 3; const SX = +sx;

// A body: the PAW is the outermost point of the figure between the hem and the shoulder. tip = the mean of the outermost 1 % of the vertices with y in [0.33, 0.6] (|z| < 0.2, x > x0 + 0.19), shoulder = (SX, ARMFIT_SY default 0.63);
// the bind arm is the line shoulder -> tip (T body: the same with y ~ shoulder). Elbow / wrist at the wolf's ratios. Check the result on the overlay / sheets: the arm axis must run through the sleeve.
const paw = (sg) => { const c = []; for (let i = 0; i < n; i++) { const x = sg * P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x > 0.15 && y > +(process.env.ARMFIT_Y ?? 0.33) && y < +(process.env.ARMFIT_YMAX ?? 0.62) && Math.abs(z) < 0.25) c.push([x, y, z]); } if (c.length < 30) throw new Error(`only ${c.length} candidate vertices on side ${sg}: is the mesh an A / T body of height 1?`); c.sort((p, q) => q[0] - p[0]); const t = c.slice(0, Math.max(8, Math.round(c.length * 0.02))); return { n: c.length, tip: [0, 1, 2].map((k) => t.reduce((s2, p) => s2 + p[k], 0) / t.length) }; };
const pl = paw(1), pr = paw(-1); // tip[0] = |x| of the outermost paw vertices of each side (raw x = +tip for the left paw, -tip for the right paw)
const x0m = +((pl.tip[0] - pr.tip[0]) / 2).toFixed(4), half = (pl.tip[0] + pr.tip[0]) / 2; // body midline x0 = middle of the two paws (the processed mesh is centred on its bounding box, tail / ears included: not the body axis)
const sh = [SX, process.env.ARMFIT_T ? pl.tip[1] : +(process.env.ARMFIT_SY ?? 0.63)], z0 = pl.tip[2], v = [half - sh[0], pl.tip[1] - sh[1]], L = Math.hypot(v[0], v[1]), d = [v[0] / L, v[1] / L]; const cand = { length: pl.n + pr.n };
const at = (f) => [+(sh[0] + d[0] * L * f).toFixed(4), +(sh[1] + d[1] * L * f).toFixed(4), +z0.toFixed(4)];
const arm = { shoulder: [SX, +sh[1].toFixed(4), +z0.toFixed(4)], elbow: at(0.482), wrist: at(0.708), tip: at(1), x0: x0m };
const out = new URL('./bindfits.json', import.meta.url); const cur = existsSync(out) ? JSON.parse(readFileSync(out)) : {}; cur[name] = arm; writeFileSync(out, JSON.stringify(cur, null, 1));
console.log(name, JSON.stringify(arm), `arm line ${((Math.atan2(d[0], -d[1]) * 180) / Math.PI).toFixed(1)} deg from the body (T = 90), length ${L.toFixed(3)}, ${cand.length} candidates`);
