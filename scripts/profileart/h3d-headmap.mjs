// HUMAN 3D: radial surface map of the head of the processed human.glb = first-hit distance of rays from the head centre (0, 0.845, 0) over azimuth x elevation (72 x 37). The procedural shells (hair / beard / covering)
// sit on this REAL surface (not on an ellipsoid), and the contour warp is applied to the surface point, so a shell follows the cheeks / chin / forehead of the Tripo head.
//   node scripts/profileart/h3d-headmap.mjs <model.glb> <out.json>      env: M3D_TOOLS
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/x.js`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const [glb, out] = process.argv.slice(2);
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(glb);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]; const P = prim.getAttribute('POSITION').getArray(), I = prim.getIndices().getArray();
const C = [0, 0.845, 0], NU = 72, NV = 37; const tris = []; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (Math.max(P[a + 1], P[b + 1], P[c + 1]) < 0.55) continue; tris.push([P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]]); }
const R = [];
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const th = (i / NU) * Math.PI * 2, ph = (j / (NV - 1) - 0.5) * Math.PI, d = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)]; let best = 1e9;
  for (const T of tris) { const e1 = [T[3] - T[0], T[4] - T[1], T[5] - T[2]], e2 = [T[6] - T[0], T[7] - T[1], T[8] - T[2]]; const pv = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]; const det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2]; if (Math.abs(det) < 1e-12) continue; const iv = 1 / det; const tv = [C[0] - T[0], C[1] - T[1], C[2] - T[2]]; const u = (tv[0] * pv[0] + tv[1] * pv[1] + tv[2] * pv[2]) * iv; if (u < 0 || u > 1) continue; const q = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]]; const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * iv; if (v < 0 || u + v > 1) continue; const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * iv; if (t > 1e-4 && t < best) best = t; }
  R.push(best > 1 ? 0.16 : +best.toFixed(4));
}
// the glasses frame stands in front of the surface: the first hit from the centre is the head under it, except where the ray crosses a lens: fine (lens is outside the skin). Smooth the map with a 3x3 mean to hide triangulation noise.
const S = R.slice(); for (let j = 1; j < NV - 1; j++) for (let i = 0; i < NU; i++) { let s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += R[(j + dj) * NU + ((i + di + NU) % NU)]; S[j * NU + i] = +(s / 9).toFixed(4); }
writeFileSync(out, JSON.stringify({ c: C, nu: NU, nv: NV, r: S }));
console.log('headmap', NU, NV, 'min', Math.min(...S), 'max', Math.max(...S));
