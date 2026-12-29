// Fox: THREE (or FOUR) thick fluffy tails by duplicating the Tripo tail (PROFILE-3D.md section 7l; owner: "太いしっぽを3本か4本"; the 8 thin leaf tails of 7k were rejected).
//   node scripts/profileart/a3d-tails3.mjs <in.glb (plain or rigged)> <out.glb (plain)> [n=3]      env: A3D_TAILS=3|4, T3_ZMAX (tail / robe cut, default -0.085), M3D_TOOLS (unused)
// 1. donor = the Tripo tail: seed = triangles behind the robe (centroid z < -0.15, 0.1 < y < 0.5, |x| < 0.12), grown over position-welded neighbours up to z < T3_ZMAX (the tail merges into the robe back, the cut is the root ring);
// 2. the donor's open root loops are closed by a centroid fan (buried in the robe, only occlusion);
// 3. N-1 copies (3: left / right; 4: left / right + a short crown tail pointing up) = the donor vertices rotated about the root-ring centre (z axis = the view axis from behind: fan left / right and up; y twist; x pitch), scaled 0.92-1.0
//    (thick, not slimmed), shifted 1.5 cm forward so the roots stay buried in the robe back. The ORIGINAL tail stays untouched (centre tail), so no hole is left in the robe.
// 4. UVs / normals (rotated) are copied: the copies sample the donor's texels, so albedo, the three masks and the looks are NOT changed at all (blue tips are the tail region -> tinted by member colour);
// 5. material.extras.tails3 = { v0, block, copies, src } : the rig (rig/build.mjs `tails3Weights`) gives every copy vertex the skin weights of its donor vertex (same tail1-3 / hips blend, shared sway).
import { writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
import { readGlb, writeGlb } from './rig/glb.mjs'; import { uncut } from './rig/sleevecut.mjs'; import { regionLabels } from './rig/mesh.mjs';
const [inP, outP, nArg] = process.argv.slice(2); const N = +(nArg ?? process.env.A3D_TAILS ?? 3); const ZMAX = +(process.env.T3_ZMAX ?? -0.085); const dbg = process.env.T3_DEBUG;
// an already rigged / sleeve-cut input is restored to the original mesh first (build.mjs cuts again)
const m = uncut(readGlb(inP));
{ const X = m.material?.extras?.tails3; if (X) { // an input that already has copies (re-run on the shipped 3-tail model): drop them, the donor is the original tail
  const keep = []; for (let t = 0; t < m.index.length / 3; t++) if (m.index[t * 3] < X.v0 && m.index[t * 3 + 1] < X.v0 && m.index[t * 3 + 2] < X.v0) keep.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]);
  m.position = m.position.slice(0, X.v0 * 3); m.normal = m.normal.slice(0, X.v0 * 3); m.uv = m.uv.slice(0, X.v0 * 2); m.index = new m.index.constructor(keep); const { tails3, ...ex } = m.material.extras; m.material = { ...m.material, extras: ex }; console.log('previous copies dropped, tris', keep.length / 3); } }
const nV = m.position.length / 3, nT = m.index.length / 3, P = m.position, NR = m.normal;
// ---- donor
const ALB0 = await sharp(m.image).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const AW0 = ALB0.info.width;
const texSum = (v) => { const o = (Math.min(AW0 - 1, Math.floor(m.uv[v * 2 + 1] * AW0)) * AW0 + Math.min(AW0 - 1, Math.floor(m.uv[v * 2] * AW0))) * 3; return [ALB0.data[o] + ALB0.data[o + 1] + ALB0.data[o + 2], ALB0.data[o], ALB0.data[o + 2]]; };
const isDark = (t) => [0, 1, 2].some((k) => { const [sm_, r, b] = texSum(m.index[t * 3 + k]); return sm_ < +(process.env.T3_DARK ?? 400) && r > b - 12; }); // dark / brown ink or trouser texels never belong to the fur donor
const LAB = await regionLabels('fox', m.uv); // region id per vertex (masks in public/animal3d): robe / trim triangles are never donor (they are the robe back the tail root merges into)
const isRobe = (t) => [0, 1, 2].filter((k) => { const l = LAB[m.index[t * 3 + k]]; return l === 1 || l === 2; }).length >= 2;
const q = (i) => `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
const wid = new Int32Array(nV), mp = new Map(); for (let i = 0; i < nV; i++) { const k = q(i); let id = mp.get(k); if (id === undefined) { id = mp.size; mp.set(k, id); } wid[i] = id; }
const vt = Array.from({ length: mp.size }, () => []); for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) vt[wid[m.index[t * 3 + k]]].push(t);
const cen = (t) => [0, 1, 2].map((c) => (P[m.index[t * 3] * 3 + c] + P[m.index[t * 3 + 1] * 3 + c] + P[m.index[t * 3 + 2] * 3 + c]) / 3);
const inS = new Uint8Array(nT), st = []; for (let t = 0; t < nT; t++) { const c = cen(t); if (!isDark(t) && c[2] < -0.15 && c[1] > 0.1 && c[1] < 0.5 && Math.abs(c[0]) < 0.12) { inS[t] = 1; st.push(t); } }
while (st.length) { const t = st.pop(); for (let k = 0; k < 3; k++) for (const u of vt[wid[m.index[t * 3 + k]]]) { if (inS[u] || cen(u)[2] > ZMAX || isRobe(u) || isDark(u) || cen(u)[1] > +(process.env.T3_YTOP ?? 0.375) || Math.abs(cen(u)[0]) > +(process.env.T3_XMAX ?? 0.072)) continue; inS[u] = 1; st.push(u); } }
{ const comp = new Int32Array(nT).fill(-1); const sizes = []; for (let t0 = 0; t0 < nT; t0++) { if (!inS[t0] || comp[t0] >= 0) continue; const id = sizes.length; let n = 0; const stk = [t0]; comp[t0] = id; while (stk.length) { const t = stk.pop(); n++; for (let k = 0; k < 3; k++) for (const u of vt[wid[m.index[t * 3 + k]]]) if (inS[u] && comp[u] < 0) { comp[u] = id; stk.push(u); } } sizes.push(n); } const big = sizes.indexOf(Math.max(...sizes)); for (let t = 0; t < nT; t++) if (inS[t] && comp[t] !== big) inS[t] = 0; console.log('donor components', sizes.join(',')); }
const S = []; for (let t = 0; t < nT; t++) if (inS[t]) S.push(t);
// scraps: dark / brown triangles that touch the donor region (the old tail's stitched root: trouser / ink texels hidden inside the tail in the one-tail model, a dark patch on the tail side once the tail is moved): not donor, but recoloured with the clean fur texel below
const scrap = new Uint8Array(nT); { const inR = Uint8Array.from(inS); const stk2 = [...S]; while (stk2.length) { const t = stk2.pop(); for (let k = 0; k < 3; k++) for (const u of vt[wid[m.index[t * 3 + k]]]) { if (inR[u] || !isDark(u) || cen(u)[2] > ZMAX + 0.02 || Math.abs(cen(u)[0]) > 0.11 || cen(u)[1] < 0.1) continue; inR[u] = 1; scrap[u] = 1; stk2.push(u); } } }
 console.log('donor triangles', S.length);
// vertices of the donor (original ids), local numbering
const loc = new Map(), src = []; for (const t of S) for (let k = 0; k < 3; k++) { const v = m.index[t * 3 + k]; if (!loc.has(v)) { loc.set(v, src.length); src.push(v); } }
// cap texel: a clean white-fur texel of the donor (the cut-ring fans must NOT take the texel of a ring vertex: the cut runs through the dark ink edge / robe texels and showed as scorch marks from the side)
const ALB = await sharp(m.image).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const AW = ALB.info.width; let FUR_UV = null, furBest = -1;
for (const v of src) { const u = m.uv[v * 2], w = m.uv[v * 2 + 1], o = (Math.min(AW - 1, Math.floor(w * AW)) * AW + Math.min(AW - 1, Math.floor(u * AW))) * 3; const r = ALB.data[o], g = ALB.data[o + 1], b = ALB.data[o + 2]; const sc = Math.min(r, g, b) - Math.max(0, b - r + 12) * 4; if (sc > furBest) { furBest = sc; FUR_UV = [u, w]; } }
// robe texel for the donor's OLD place (a hole in the robe back): the median-coloured robe-labelled texel near the tail root, so the patch has exactly the robe colour
let ROBE_UV = FUR_UV; { const cand = []; for (let v = 0; v < nV; v++) { const l = LAB[v]; if (l !== 1) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (Math.abs(x) > 0.16 || y < 0.25 || y > 0.55 || z > -0.03) continue; const u = m.uv[v * 2], w = m.uv[v * 2 + 1], o = (Math.min(AW - 1, Math.floor(w * AW)) * AW + Math.min(AW - 1, Math.floor(u * AW))) * 3; cand.push([ALB.data[o], ALB.data[o + 1], ALB.data[o + 2], u, w]); }
  if (cand.length) { const med = [0, 1, 2].map((c) => cand.map((q) => q[c]).sort((a, b) => a - b)[cand.length >> 1]); cand.sort((a, b) => Math.hypot(a[0] - med[0], a[1] - med[1], a[2] - med[2]) - Math.hypot(b[0] - med[0], b[1] - med[1], b[2] - med[2])); ROBE_UV = [cand[0][3], cand[0][4]]; console.log('robe patch texel', cand[0].slice(0, 3).join(','), 'from', cand.length); } }
console.log('cap fur texel uv', FUR_UV.map((x) => x.toFixed(4)).join(','), 'score', furBest);
const tris = S.map((t) => [0, 1, 2].map((k) => loc.get(m.index[t * 3 + k])));
// boundary loops (welded) -> centroid fans
const boundaryLoops = (TL) => {
const edges = new Map(); for (const t of TL) for (let k = 0; k < 3; k++) { const a = wid[m.index[t * 3 + k]], b = wid[m.index[t * 3 + (k + 1) % 3]]; const key = a < b ? a + '_' + b : b + '_' + a; edges.set(key, (edges.get(key) ?? 0) + 1); }
const bnd = []; for (const t of TL) for (let k = 0; k < 3; k++) { const ia = m.index[t * 3 + k], ib = m.index[t * 3 + (k + 1) % 3]; const a = wid[ia], b = wid[ib]; const key = a < b ? a + '_' + b : b + '_' + a; if (edges.get(key) === 1) bnd.push({ ia, ib, a, b }); }
const out = new Map(); for (const e of bnd) { if (!out.has(e.a)) out.set(e.a, []); out.get(e.a).push(e); } const usedE = new Set(), loops = [];
for (const e0 of bnd) { if (usedE.has(e0)) continue; const lp = []; let e = e0; while (e && !usedE.has(e)) { usedE.add(e); lp.push(e); const nx = out.get(e.b); e = nx ? nx.find((x) => !usedE.has(x)) : null; } if (lp.length >= 3) loops.push(lp); }
  return loops; };
const loops = boundaryLoops(S);
// REMOVAL set (RAISE): the whole old tail incl. the side strips beyond the donor's |x| cut, dark scraps and the root spike (they showed as a differently coloured bulge / white rim on the robe back): same growth without the x / dark limits
const REM = new Uint8Array(nT); for (const t of S) REM[t] = 1; { const stk3 = [...S]; const XR = +(process.env.T3_XREM ?? 0.14); while (stk3.length) { const t = stk3.pop(); for (let k = 0; k < 3; k++) for (const u of vt[wid[m.index[t * 3 + k]]]) { if (REM[u] || cen(u)[2] > +(process.env.T3_ZREM ?? -0.045) || isRobe(u) || Math.abs(cen(u)[0]) > XR || cen(u)[1] < 0.1) continue; REM[u] = 1; stk3.push(u); } } }
const remV = new Set(); const REML = []; for (let t = 0; t < nT; t++) if (REM[t]) REML.push(t); for (const t of REML) for (let k = 0; k < 3; k++) remV.add(m.index[t * 3 + k]); const remLoops = boundaryLoops(REML); console.log('removal triangles', REML.length, 'loops', remLoops.map((l) => l.length).join(','));
if (process.env.T3_LOOPDBG) { const robe = []; for (let v = 0; v < nV; v++) { if (LAB[v] !== 1 && LAB[v] !== 2) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (z < -0.02 && Math.abs(x) < 0.25 && y > 0.1 && y < 0.62) robe.push([x, y, z]); }
  const zr = (x, y) => { const d = robe.map((q) => [Math.hypot(q[0] - x, q[1] - y), q[2]]).sort((a, b) => a[0] - b[0]).slice(0, 8); let sw = 0, sz = 0; for (const [dd, z] of d) { const w = 1 / (dd + 0.004) ** 2; sw += w; sz += w * z; } return sz / sw; };
  for (const lp of remLoops) { let mx = 0, sum = 0; const rows = []; for (const e of lp) { const x = P[e.ia * 3], y = P[e.ia * 3 + 1], z = P[e.ia * 3 + 2]; const d = z - zr(x, y); mx = Math.max(mx, Math.abs(d)); sum += d; rows.push([x.toFixed(3), y.toFixed(3), z.toFixed(3), d.toFixed(3)].join(' ')); } console.log('loop', lp.length, 'maxdev', mx.toFixed(3), 'meandev', (sum / lp.length).toFixed(3)); if (lp.length > 20) console.log(rows.filter((_, i) => i % 6 === 0).join('\n')); } }
console.log('boundary loops', loops.map((l) => l.length).join(','));
// the root ring = the loop with the highest centroid (top of the tail)
const loopC = loops.map((lp) => { const c = [0, 0, 0]; for (const e of lp) for (let k = 0; k < 3; k++) c[k] += P[e.ia * 3 + k] / lp.length; return c; });
const rootI = loops.reduce((b, l, i) => (l.length > loops[b].length ? i : b), 0); const PIVY = process.env.T3_PIVY ?? 0.43; let ymax = -1e9; for (const v of src) ymax = Math.max(ymax, P[v * 3 + 1]); const PIV = (process.env.T3_PIV ?? `0,${(+PIVY).toFixed(3)},-0.085`).split(',').map(Number); console.log('root ring centre', PIV.map((x) => x.toFixed(3)).join(','));
// ---- copies
const D = Math.PI / 180;
const YAW = +(process.env.T3_YAW ?? 26), DROP = +(process.env.T3_DROP ?? 0.045), PLOW = +(process.env.T3_PITCH_LOW ?? 2), SL = +(process.env.T3_SCALE_LOW ?? 0.95); // lower pair: YAW degrees off the centre line (view from behind), DROP lower, pitched back PLOW degrees
const RISE = +(process.env.T3_RISE ?? 0), PTOP = +(process.env.T3_PITCH_TOP ?? 28), FWD_TOP = +(process.env.T3_FWD_TOP ?? 0.035); // top tail: root RISE higher, pitched up PTOP degrees (tip clearly above the lower tips), its root 1.2 cm into the robe only = it lies further back, ON the lower pair
const RAISE = (process.env.T3_RAISE ?? '1') !== '0'; // 1: the donor tail is removed from its place and re-added as the raised top tail (its root ring is capped inside the robe); 0: the donor stays where it was
const COPIES = [...(RAISE ? [{ a: 0, tw: 0, pt: PTOP, s: +(process.env.T3_SCALE_TOP ?? 0.85), side: 0, dy: RISE, fwd: FWD_TOP }] : []), { a: YAW, tw: 6, pt: PLOW, s: SL, side: 1, dy: -DROP }, { a: -YAW, tw: -6, pt: PLOW, s: SL * 0.97, side: -1, dy: -DROP * 1.05 }, ...(N === 4 ? [{ a: 176, tw: 0, pt: -4, s: 0.62, side: 1, dy: 0.02 }] : [])];
const FWD = +(process.env.T3_FWD ?? 0.035); // roots buried in the robe back
const rotAll = (v, a, tw, pt) => { // rotate about z by a (deg), then y by tw, then x by pt  (applied to a vector relative to the pivot)
  let [x, y, z] = v; let c = Math.cos(a * D), s = Math.sin(a * D); [x, y] = [x * c - y * s, x * s + y * c]; c = Math.cos(tw * D); s = Math.sin(tw * D); [x, z] = [x * c + z * s, -x * s + z * c]; c = Math.cos(pt * D); s = Math.sin(pt * D); [y, z] = [y * c - z * s, y * s + z * c]; return [x, y, z]; };
const posO = Array.from(P), norO = Array.from(NR), uvO = Array.from(m.uv), idxO = []; for (let t = 0; t < nT; t++) if (!(RAISE && REM[t])) idxO.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]); const v0 = posO.length / 3; let block = 0;
for (const C of COPIES) { const base = posO.length / 3; const mine = []; // vertex list: donor vertices, then cap centres
  for (const v of src) { const r = rotAll([P[v * 3] - PIV[0], P[v * 3 + 1] - PIV[1], P[v * 3 + 2] - PIV[2]], C.a, C.tw, C.pt).map((x) => x * C.s); posO.push(PIV[0] + r[0], PIV[1] + r[1] + C.dy, PIV[2] + r[2] + (C.fwd ?? FWD)); const n = rotAll([NR[v * 3], NR[v * 3 + 1], NR[v * 3 + 2]], C.a, C.tw, C.pt); norO.push(...n); uvO.push(m.uv[v * 2], m.uv[v * 2 + 1]); mine.push(v); }
  for (const t of tris) idxO.push(t[0] + base, t[1] + base, t[2] + base);
  // caps: centroid fan per loop; fan vertices are DUPLICATES of the ring vertices (same position / normal) with the clean fur texel, never the ring texels
  for (const lp of loops) { const cc = [0, 0, 0]; for (const e of lp) for (let k = 0; k < 3; k++) cc[k] += P[e.ia * 3 + k] / lp.length; const r = rotAll([cc[0] - PIV[0], cc[1] - PIV[1], cc[2] - PIV[2]], C.a, C.tw, C.pt).map((x) => x * C.s); const l0 = lp[0].ia; const ci = posO.length / 3; posO.push(PIV[0] + r[0], PIV[1] + r[1] + C.dy, PIV[2] + r[2] + (C.fwd ?? FWD)); norO.push(NR[l0 * 3], NR[l0 * 3 + 1], NR[l0 * 3 + 2]); uvO.push(...FUR_UV); mine.push(l0);
    const dup = new Map(); const dv = (vi) => { let id = dup.get(vi); if (id === undefined) { id = posO.length / 3; dup.set(vi, id); const b = base + loc.get(vi); posO.push(posO[b * 3], posO[b * 3 + 1], posO[b * 3 + 2]); norO.push(norO[b * 3], norO[b * 3 + 1], norO[b * 3 + 2]); uvO.push(...FUR_UV); mine.push(vi); } return id; };
    for (const e of lp) { const a = dv(e.ia), b = dv(e.ib); idxO.push(b, a, ci, a, b, ci); } } // both windings (closed, occlusion only)
  block = mine.length; if (!global.SRC) global.SRC = mine; }
if (RAISE) { // the hole the old tail leaves in the robe back: a thin ROBE-coloured wall (membrane) on the robe's own back surface (z from the robe vertices around the hole), 4 mm INSIDE it, so it is hidden under the robe wherever the robe exists and only closes the real opening; no fan bulge
  const robe = []; for (let v = 0; v < nV; v++) { if (LAB[v] !== 1 && LAB[v] !== 2) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (z < -0.02 && Math.abs(x) < 0.3 && y > 0.1 && y < 0.66 && !remV.has(v)) robe.push([x, y, z]); }
  const zr = (x, y) => { const d = robe.map((q) => [Math.hypot(q[0] - x, q[1] - y), q[2]]).sort((a, b) => a[0] - b[0]); let sw = 0, sz = 0; for (const [dd, z] of d.slice(0, 10)) { const w = 1 / (dd + 0.006) ** 2; sw += w; sz += w * z; } return [sz / sw, d[0][0]]; };
  let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9; for (const t of REML) for (let k = 0; k < 3; k++) { const v = m.index[t * 3 + k]; bx0 = Math.min(bx0, P[v * 3]); bx1 = Math.max(bx1, P[v * 3]); by0 = Math.min(by0, P[v * 3 + 1]); by1 = Math.max(by1, P[v * 3 + 1]); }
  let hemY = 1e9; for (const q of robe) if (Math.abs(q[0]) < 0.12) hemY = Math.min(hemY, q[1]); const G = +(process.env.T3_WALLG ?? 0.015), M = 0.0, INS = +(process.env.T3_WALLINS ?? 0.008); const gx = [], gy = []; const XW = +(process.env.T3_WALLX ?? 0.16); for (let x = -XW; x <= XW + 1e-9; x += G) gx.push(x); for (let y = hemY + 0.02; y <= by1 + 0.002; y += G) gy.push(y);
  const vid = new Map(); const gv = (i, j) => { const key = i + ',' + j; let id = vid.get(key); if (id === undefined) { const [z, dist] = zr(gx[i], gy[j]); id = { v: posO.length / 3, ok: (gy[j] > hemY + 0.02 && gy[j] < by1 + 0.002) }; vid.set(key, id); posO.push(gx[i], gy[j], z + INS); norO.push(0, 0, -1); uvO.push(...ROBE_UV); } return id; };
  let nq = 0; for (let i = 0; i + 1 < gx.length; i++) for (let j = 0; j + 1 < gy.length; j++) { const a = gv(i, j), b = gv(i + 1, j), c = gv(i, j + 1), d = gv(i + 1, j + 1); if (!(a.ok && b.ok && c.ok && d.ok)) continue; idxO.push(a.v, c.v, b.v, b.v, c.v, d.v); nq++; } // both windings
  console.log('robe wall quads', nq, 'hemY', hemY.toFixed(3), 'grid', gx.length, 'x', gy.length); }
{ let ns = 0; for (let t = 0; t < nT; t++) if (scrap[t]) { ns++; }
  // rebuild triangles of scraps with duplicated vertices carrying the fur texel (idxO starts with the kept original triangles in order; find them by matching original index triples)
  const keyT = (a, b, c) => a + '_' + b + '_' + c; const want = new Map(); for (let t = 0; t < nT; t++) if (scrap[t]) want.set(keyT(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]), 1);
  const dupv = new Map(); const dvs = (vi) => { let id = dupv.get(vi); if (id === undefined) { id = posO.length / 3; dupv.set(vi, id); posO.push(P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2]); norO.push(NR[vi * 3], NR[vi * 3 + 1], NR[vi * 3 + 2]); uvO.push(...FUR_UV); } return id; };
  for (let q = 0; q < nT * 3 && q < idxO.length; q += 3) { if (want.has(keyT(idxO[q], idxO[q + 1], idxO[q + 2]))) { idxO[q] = dvs(idxO[q]); idxO[q + 1] = dvs(idxO[q + 1]); idxO[q + 2] = dvs(idxO[q + 2]); } }
  console.log('scrap triangles recoloured', ns); }
const nvOut = posO.length / 3; console.log('copies', COPIES.length, 'tris', nT, '->', idxO.length / 3, 'verts', nV, '->', nvOut);
const o = { ...m, position: Float32Array.from(posO), normal: Float32Array.from(norO), uv: Float32Array.from(uvO), index: nvOut < 65536 ? Uint16Array.from(idxO) : Uint32Array.from(idxO) };
o.material = { ...(m.material ?? {}), extras: { ...(m.material?.extras ?? {}), tails3: { v0, block, copies: COPIES.length, n: N, src: global.SRC } } };
writeGlb(outP, o, null);
if (dbg) { const ix = []; for (const t of S) ix.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]); writeGlb(dbg, { ...m, index: Uint32Array.from(ix) }, null); }
