// Skin weights for the 8 animals: a deterministic, position-keyed "tube + column" weighting with surface smoothing.
//   body column  (hips / spine / chest / neck / head): hat functions over y (smooth blends at the waist, chest, neck/head),
//   limbs        (arms, legs, tail, ears): distance to the limb polyline in units of the limb radius (soft membership), surface normal vs radial direction
//                (a sheet that faces away from the limb axis belongs to the body), weights along the chain from smooth blends around each joint,
//                and a root ramp so the limb fades into the body near its attachment,
//   robe skirt   (below the waist): hips -> 4 hem bones by height (waist..hem) and angle around the body axis,
//   then 2 rounds of edge-weighted smoothing on the welded surface graph, max 4 influences, normalised.
// Everything is computed per WELDED vertex (UV-seam duplicates share a position), so seams can not tear; normals are rebuilt from the geometry for the same reason.
import { BONES, BONE_INDEX, jointsOf } from './skeleton.mjs';
import { weld, adjacency } from './mesh.mjs';

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const len = (a) => Math.hypot(a[0], a[1], a[2]);

/** closest point on a polyline: { d, s (arc length), p, seg } */
function onPoly(poly, p) {
  let best = { d: 1e9, s: 0, q: null }; let acc = 0;
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1]; const ab = sub(b, a); const L = len(ab) || 1e-9; const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (L * L))); const q = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]; const d = len(sub(p, q));
    if (d < best.d) best = { d, s: acc + t * L, q }; acc += L;
  }
  return best;
}
const arcs = (poly) => { const out = [0]; for (let i = 0; i + 1 < poly.length; i++) out.push(out[i] + len(sub(poly[i + 1], poly[i]))); return out; };

/** per-animal limb radii (model units); the default fits the template, deltas are tuned from the weight QA sheets */
export const RADII = { arm: 0.085, leg: 0.075, foot: 0.085, tail: 0.06, ear: 0.1 };

/** area-weighted smooth normals per welded vertex */
function weldedNormals(wid, wcount, wpos, index) {
  const n = new Float64Array(wcount * 3);
  for (let t = 0; t < index.length; t += 3) { const a = wid[index[t]], b = wid[index[t + 1]], c = wid[index[t + 2]]; if (a === b || b === c || a === c) continue;
    const A = [wpos[a * 3], wpos[a * 3 + 1], wpos[a * 3 + 2]], B = [wpos[b * 3], wpos[b * 3 + 1], wpos[b * 3 + 2]], C = [wpos[c * 3], wpos[c * 3 + 1], wpos[c * 3 + 2]];
    const u = sub(B, A), v = sub(C, A); const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const w of [a, b, c]) { n[w * 3] += f[0]; n[w * 3 + 1] += f[1]; n[w * 3 + 2] += f[2]; } }
  for (let i = 0; i < wcount; i++) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; n[i * 3] /= l; n[i * 3 + 1] /= l; n[i * 3 + 2] /= l; }
  return n;
}

/** weights for one welded vertex position p (normal nrm): Float64Array(nbones) */
export function weightAt(fit, J, p, nrm, rad = RADII) {
  const nb = BONES.length; const w = new Float64Array(nb); const y = p[1]; const x0 = fit.x0;
  // ---- body column: hips / spine / chest / neck / head over y
  const colBones = ['hips', 'spine', 'chest', 'neck', 'head']; const colY = [J.hips[1], J.spine[1], J.chest[1], J.neck[1], J.head[1]];
  const col = new Float64Array(nb);
  const blend = (v0, v1, y0, y1) => sstep(y0, y1, y);
  // hips below spine joint, spine between, chest, neck, head (head fully above headFull)
  const hs = blend(0, 1, colY[0] + 0.0, colY[1] + 0.02); const sc = blend(0, 1, colY[1] + 0.01, colY[2] + 0.02); const cn = blend(0, 1, colY[2] + 0.02, colY[3] + 0.02); const nh = blend(0, 1, fit.neckBlend?.[0] ?? colY[3] + 0.02, fit.neckBlend?.[1] ?? colY[4] + 0.05);
  col[BONE_INDEX.hips] = (1 - hs); col[BONE_INDEX.spine] = hs * (1 - sc); col[BONE_INDEX.chest] = hs * sc * (1 - cn); col[BONE_INDEX.neck] = hs * sc * cn * (1 - nh); col[BONE_INDEX.head] = hs * sc * cn * nh;
  // ---- skirt: below the waist the robe hangs from the hips and flares on the 4 hem bones
  const hemY = fit.hem.hemY ?? 0.2; const h = sstep(fit.hipY + 0.0, hemY + 0.02, y); // 0 at the waist .. 1 at the hem
  const th = (Math.atan2(p[0] - x0, p[2] - 0.0) + 2 * Math.PI) % (2 * Math.PI); // angle from +z towards +x
  const anchors = [[Math.PI / 4, 'hemFL'], [(3 * Math.PI) / 4, 'hemBL'], [(5 * Math.PI) / 4, 'hemBR'], [(7 * Math.PI) / 4, 'hemFR']]; const hw = {};
  for (let k = 0; k < 4; k++) { let d = Math.abs(th - anchors[k][0]); d = Math.min(d, 2 * Math.PI - d); hw[anchors[k][1]] = Math.max(0, 1 - d / (Math.PI / 2)); }
  const hsum = Object.values(hw).reduce((a, b) => a + b, 0) || 1;
  const body = new Float64Array(nb); for (let i = 0; i < nb; i++) body[i] = col[i];
  const skirtOn = y < fit.hipY + 0.02 ? 1 : 0; // only the robe below the waist (legs / limbs override below)
  if (skirtOn) { const k = h; for (const n of Object.keys(hw)) body[BONE_INDEX[n]] += col[BONE_INDEX.hips] * k * (hw[n] / hsum); body[BONE_INDEX.hips] = col[BONE_INDEX.hips] * (1 - k); }
  // ---- limbs
  const members = []; const tips = jointsOf(fit).tips; const legFootS = arcs([J.upperLegL, J.lowerLegL, J.footL])[2];
  const limb = (poly, names, r, joints, opt = {}) => { // names: bones along the chain (one per joint segment start), joints: arc lengths of the joints after the first, rootRamp: arc length over which the limb fades in
    const { d, s, q } = onPoly(poly, p); const radial = sub(p, q); const rl = len(radial); const out = rl > 1e-6 ? dot(nrm, radial) / rl : 1; let rho = d / (r * (opt.rScale?.(s) ?? 1)); if (out < -0.15) rho *= 1 + (-0.15 - out) * 4; // a surface that faces the axis does not belong to this tube
    let m = sstep(1.45, 0.95, rho); if (opt.gate) m *= opt.gate(p, s); if (opt.root) m *= sstep(0, opt.root, s);
    if (m <= 0.002) return; const a = arcs(poly); const lw = new Float64Array(nb); const bw = opt.blendW ?? 0.03; let rem = 1;
    // sequential smooth hand-over from bone i to bone i+1 around joint i+1
    for (let i = 0; i < names.length - 1; i++) { const js = a[i + 1]; const bwi = (opt.bw?.[i] ?? bw); const t = sstep(js - bwi, js + bwi, s); lw[BONE_INDEX[names[i]]] += rem * (1 - t); rem *= t; }
    lw[BONE_INDEX[names[names.length - 1]]] += rem; members.push({ m, lw, tag: names[0] });
  };
  const L = (n) => J[n];
  for (const sd of ['L', 'R']) {
    limb([L('upperArm' + sd), L('foreArm' + sd), L('hand' + sd), tips['hand' + sd]], ['upperArm' + sd, 'foreArm' + sd, 'hand' + sd], rad.arm, null, { root: 0.07, bw: [0.03, 0.025], gate: fit.armHole ? (p) => sstep(fit.armHole.r[0], fit.armHole.r[1], Math.hypot(p[0] - fit.armHole.c[0], p[1] - fit.armHole.c[1], p[2] - fit.armHole.c[2])) : undefined }); // fit.armHole: the robe wall behind the arm that was repaired after the dog's tail was cut off (a3d-tail.mjs): it follows the body, not the swinging sleeve
    limb([L('upperLeg' + sd), L('lowerLeg' + sd), L('foot' + sd), tips['foot' + sd]], ['upperLeg' + sd, 'lowerLeg' + sd, 'foot' + sd], rad.leg, null, { rScale: (s) => (s > legFootS ? rad.foot / rad.leg : 1), bw: [0.03, 0.02], gate: (q) => sstep(hemY + 0.03, hemY - 0.01, q[1]) });
    limb([L('ear' + sd), tips['ear' + sd]], ['ear' + sd], rad.ear, null, { root: 0.035, gate: (q) => sstep(0.74, 0.8, q[1]) });
  }
  limb([J.tail1, J.tail2, J.tail3, tips.tail3], ['tail1', 'tail2', 'tail3'], fit.tailR ?? rad.tail, null, { gate: (q) => sstep((fit.tailGate ?? [-0.15, -0.175])[0], (fit.tailGate ?? [-0.15, -0.175])[1], q[2]) * (q[1] < 0.62 ? 1 : 0), bw: [0.03, 0.03] }); // fit.tailGate: z range where the tail takes over from the robe (default -0.15..-0.175; dog -0.09..-0.12: its tail leaves the robe side wall)
  // competitive normalisation: limbs may not exceed 1 in total
  let M = members.reduce((s, k) => s + k.m, 0); const sc2 = M > 1 ? 1 / M : 1; M = Math.min(1, M);
  for (let i = 0; i < nb; i++) w[i] = body[i] * (1 - M);
  for (const mb of members) for (let i = 0; i < nb; i++) w[i] += mb.m * sc2 * mb.lw[i];
  return w;
}

/** whole mesh: returns { joints: Uint8Array(4n), weights: Float32Array(4n) } per ORIGINAL vertex (seam duplicates identical) */
export function computeWeights(m, fit, o = {}) {
  const nb = BONES.length; const { J } = jointsOf(fit); const rad = { ...RADII, ...(fit.radii ?? {}) };
  const wd = weld(m.position, 2e-4); const adj = adjacency(wd.wid, wd.count, wd.pos, m.index); const nrm = weldedNormals(wd.wid, wd.count, wd.pos, m.index);
  let W = Array.from({ length: wd.count }, (_, i) => weightAt(fit, J, [wd.pos[i * 3], wd.pos[i * 3 + 1], wd.pos[i * 3 + 2]], [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]], rad));
  const rounds = o.smooth ?? 2, alpha = o.alpha ?? 0.4;
  for (let r = 0; r < rounds; r++) {
    const N = W.map((w, i) => { const nbr = adj[i]; if (!nbr.length) return w; const out = new Float64Array(nb); let ws = 0; for (const [j, l] of nbr) { const k = 1 / (l + 0.01); ws += k; const wj = W[j]; for (let b = 0; b < nb; b++) out[b] += k * wj[b]; } for (let b = 0; b < nb; b++) out[b] = (1 - alpha) * w[b] + alpha * (out[b] / ws); return out; });
    W = N;
  }
  const n = m.position.length / 3; const joints = new Uint8Array(n * 4), weights = new Float32Array(n * 4);
  const top = W.map((w) => { const ix = [...w.keys()].sort((a, b) => w[b] - w[a] || a - b).slice(0, 4); let s = 0; for (const i of ix) s += w[i] >= 0.015 ? w[i] : 0; if (s <= 0) { ix.length = 1; s = w[ix[0]]; } return { ix, w: ix.map((i) => (w[i] >= 0.015 ? w[i] / s : 0)) }; });
  for (let i = 0; i < n; i++) { const t = top[wd.wid[i]]; for (let k = 0; k < 4; k++) { joints[i * 4 + k] = t.ix[k] ?? 0; weights[i * 4 + k] = t.w[k] ?? 0; } }
  return { joints, weights, welded: wd, W };
}
