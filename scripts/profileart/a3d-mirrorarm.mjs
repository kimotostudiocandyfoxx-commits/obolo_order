// Arm symmetry (sheep): the Tripo mesh's right sleeve (viewer's right, model +x) is crumpled (ragged bell cuff, the remains of the stray third paw), the left one is clean (PROFILE-3D.md section 7d).
//   node scripts/profileart/a3d-mirrorarm.mjs <in.glb> <out.glb> x0,x1,y0,y1,z0,z1 [margin 0.03] [xm 0]      env: M3D_TOOLS (gltf-transform)
// Box (model units) = the right sleeve + hand zone (+x side; its inner face x0 should be the mirror plane xm so that the clasped hands meet exactly).
// 1. seam band: right vertices OUTSIDE the box but within `margin` of it are pulled onto the closest point of the mirrored left surface (weight 1 at the box face, 0 at `margin`), so the two surfaces meet at the cut.
// 2. every triangle is clipped against the box: the parts inside are dropped (the crumpled sleeve, the stray paw remains).
// 3. the left mesh, mirrored (x -> 2 xm - x, winding flipped, normals mirrored), clipped to the box, is added with its own UV: the new right sleeve wears exactly the left sleeve's texture.
// Deterministic; no external data. Vertices of changed triangles are new (flat copies), the rest of the mesh is untouched.
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const [inP, outP, boxS, marS = '0.03', xmS = '0'] = process.argv.slice(2); const bx = boxS.split(',').map(Number), MAR = +marS, XM = +xmS;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(inP); const p0 = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const Pa = p0.getAttribute('POSITION'), Na = p0.getAttribute('NORMAL'), Ua = p0.getAttribute('TEXCOORD_0'); const P = Array.from(Pa.getArray()), N = Array.from(Na.getArray()), UV = Array.from(Ua.getArray()), IDX = Array.from(p0.getIndices().getArray());
const nV0 = P.length / 3, nT0 = IDX.length / 3;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vtx = (i) => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], uv: [UV[i * 2], UV[i * 2 + 1]] });
const mirV = (v) => ({ p: [2 * XM - v.p[0], v.p[1], v.p[2]], n: [-v.n[0], v.n[1], v.n[2]], uv: v.uv });
// ---- 1. seam band
const SB = bx.map((v, k) => (k % 2 ? v + MAR + 0.02 : v - MAR - 0.02));
const inB = (c, B) => c[0] > B[0] && c[0] < B[1] && c[1] > B[2] && c[1] < B[3] && c[2] > B[4] && c[2] < B[5];
const closest = (p, a, b, c) => { const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a); const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0]; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1]; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w]; } const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return [1 - v - w, v, w]; };
const Smir = []; for (let t = 0; t < nT0; t++) { const vs = [0, 1, 2].map((k) => mirV(vtx(IDX[t * 3 + k]))); const c = [0, 1, 2].map((a) => (vs[0].p[a] + vs[1].p[a] + vs[2].p[a]) / 3); if (inB(c, SB)) Smir.push(vs); }
console.log('mirrored source triangles near the box', Smir.length);
const dBox = (p) => Math.hypot(Math.max(bx[0] - p[0], 0, p[0] - bx[1]), Math.max(bx[2] - p[1], 0, p[1] - bx[3]), Math.max(bx[4] - p[2], 0, p[2] - bx[5]));
const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
let nb = 0; const newP = P.slice(), newN = N.slice();
for (let i = 0; i < nV0; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; if (p[0] < XM - 1e-6) continue; const d = dBox(p); if (d <= 1e-9 || d >= MAR) continue; const w = 1 - sm(d / MAR);
  let best = null, bd = 1e9; for (const s of Smir) { const bc = closest(p, s[0].p, s[1].p, s[2].p); const q = [0, 1, 2].map((k) => bc[0] * s[0].p[k] + bc[1] * s[1].p[k] + bc[2] * s[2].p[k]); const dd = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (dd < bd) { bd = dd; best = { q, bc, s }; } }
  if (!best || bd > 0.06) continue; for (let k = 0; k < 3; k++) newP[i * 3 + k] += (best.q[k] - p[k]) * w; nb++; }
console.log('seam-band vertices pulled', nb);
// ---- 2/3. clipping
const planes = [[0, bx[0], 1], [0, bx[1], -1], [1, bx[2], 1], [1, bx[3], -1], [2, bx[4], 1], [2, bx[5], -1]]; // [axis, value, inside sign]
const lerpV = (a, b, t) => ({ p: a.p.map((v, k) => v + (b.p[k] - v) * t), n: a.n.map((v, k) => v + (b.n[k] - v) * t), uv: a.uv.map((v, k) => v + (b.uv[k] - v) * t) });
const splitPoly = (poly, [ax, val, sg]) => { const inn = [], out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const da = sg * (a.p[ax] - val), db = sg * (b.p[ax] - val);
    if (da >= 0) inn.push(a); if (da < 0) out.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const m = lerpV(a, b, da / (da - db)); m.p[ax] = val; inn.push(m); out.push(m); } } return { inn, out }; };
const area = (poly) => { let s = 0; for (let i = 1; i < poly.length - 1; i++) { const e1 = sub(poly[i].p, poly[0].p), e2 = sub(poly[i + 1].p, poly[0].p); s += Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2; } return s; };
const outIdx = [], outV = []; // new triangles as vertex records
const emit = (poly) => { if (poly.length < 3 || area(poly) < 1e-9) return; for (let i = 1; i < poly.length - 1; i++) outV.push(poly[0], poly[i], poly[i + 1]); };
const bboxHit = (vs) => { for (let a = 0; a < 3; a++) { const lo = Math.min(...vs.map((v) => v.p[a])), hi = Math.max(...vs.map((v) => v.p[a])); if (hi < bx[a * 2] || lo > bx[a * 2 + 1]) return false; } return true; };
const keep = []; let dropped = 0, cut = 0;
for (let t = 0; t < nT0; t++) { const ids = [0, 1, 2].map((k) => IDX[t * 3 + k]); const vs = ids.map((i) => ({ p: [newP[i * 3], newP[i * 3 + 1], newP[i * 3 + 2]], n: [newN[i * 3], newN[i * 3 + 1], newN[i * 3 + 2]], uv: [UV[i * 2], UV[i * 2 + 1]] }));
  if (!bboxHit(vs)) { keep.push(ids); continue; } let cur = vs; const pieces = []; for (const pl of planes) { const { inn, out } = splitPoly(cur, pl); if (out.length >= 3) pieces.push(out); cur = inn; if (cur.length < 3) break; }
  if (cur.length >= 3 && pieces.length === 0) { dropped++; continue; } if (cur.length < 3 && pieces.length === 1 && pieces[0].length === 3 && area(pieces[0]) > 0.999 * area(vs)) { keep.push(ids); continue; } cut++; for (const pc of pieces) emit(pc); }
console.log('triangles kept', keep.length, 'dropped inside', dropped, 'cut by the box', cut);
let added = 0; for (let t = 0; t < nT0; t++) { const vs = [0, 1, 2].map((k) => mirV(vtx(IDX[t * 3 + k]))).reverse(); /* reverse = winding flipped by the mirror */ if (!bboxHit(vs)) continue; let cur = vs; for (const pl of planes) { cur = splitPoly(cur, pl).inn; if (cur.length < 3) break; } if (cur.length >= 3) { emit(cur); added++; } }
console.log('mirrored left triangles clipped into the box', added);
// ---- write
const P2 = newP.slice(), N2 = newN.slice(), UV2 = UV.slice(), idx = []; for (const k of keep) idx.push(...k);
for (const v of outV) { const i = P2.length / 3; P2.push(...v.p); const l = Math.hypot(...v.n) || 1; N2.push(v.n[0] / l, v.n[1] / l, v.n[2] / l); UV2.push(...v.uv); idx.push(i); }
console.log('triangles', nT0, '->', idx.length / 3, 'vertices', nV0, '->', P2.length / 3);
Pa.setArray(new Float32Array(P2)); Na.setArray(new Float32Array(N2)); Ua.setArray(new Float32Array(UV2)); p0.getIndices().setArray(P2.length / 3 < 65536 ? new Uint16Array(idx) : new Uint32Array(idx));
await io.write(outP, doc);
