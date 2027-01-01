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
export function onPoly(poly, p) {
  let best = { d: 1e9, s: 0, q: null }; let acc = 0;
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1]; const ab = sub(b, a); const L = len(ab) || 1e-9; const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (L * L))); const q = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]; const d = len(sub(p, q));
    if (d < best.d) best = { d, s: acc + t * L, q }; acc += L;
  }
  return best;
}
export const arcs = (poly) => { const out = [0]; for (let i = 0; i + 1 < poly.length; i++) out.push(out[i] + len(sub(poly[i + 1], poly[i]))); return out; };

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


/** multi-source Dijkstra over the welded surface graph (edge lengths), distances above `cap` are left at 1e9 */
export function surfaceDist(adj, seeds, cap = 1e9, srcOut = null) {
  const n = adj.length; const g = new Float64Array(n).fill(1e9); const done = new Uint8Array(n); const heap = [];
  const push = (v, d) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (const v of seeds) { g[v] = 0; push(v, 0); if (srcOut) srcOut[v] = v; }
  while (heap.length) { const [d, v] = pop(); if (done[v]) continue; done[v] = 1; if (d > cap) continue; for (const [u, l] of adj[v]) { const nd = d + l; if (nd < g[u]) { g[u] = nd; if (srcOut) srcOut[u] = srcOut[v]; push(u, nd); } } }
  return g;
}

/** weights for one welded vertex position p (normal nrm): Float64Array(nbones) */
export function weightAt(fit, J, p, nrm, rad = RADII, ex = null) {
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
    const { d, s, q } = onPoly(poly, p); const radial = sub(p, q); const rl = len(radial); const out = rl > 1e-6 ? dot(nrm, radial) / rl : 1; let rho = d / (r * (opt.rScale?.(s) ?? 1)); if (out < -0.15 && !(opt.noOut && opt.noOut(s))) rho *= 1 + (-0.15 - out) * 4; // a surface that faces the axis does not belong to this tube
    const pz = opt.sharp ? opt.sharp(s) : 0; let m = sstep(1.45 - (1.45 - (opt.e0 ?? 1.1)) * pz, 0.95 - (0.95 - (opt.e1 ?? 0.9)) * pz, rho); if (opt.gate) m *= opt.gate(p, s); if (opt.root) m *= sstep(0, opt.root, s);
    if (m <= 0.002) return; const a = arcs(poly); const lw = new Float64Array(nb); const bw = opt.blendW ?? 0.03; let rem = 1;
    // sequential smooth hand-over from bone i to bone i+1 around joint i+1
    for (let i = 0; i < names.length - 1; i++) { const js = a[i + 1] + (opt.shift?.[i] ?? 0); const bwi = (opt.bw?.[i] ?? bw); const t = sstep(js - bwi, js + bwi, s); lw[BONE_INDEX[names[i]]] += rem * (1 - t); rem *= t; }
    lw[BONE_INDEX[names[names.length - 1]]] += rem; members.push({ m, lw, tag: names[0] });
  };
  const L = (n) => J[n];
  for (const sd of ['L', 'R']) {
    const sTip = arcs([L('upperArm' + sd), L('foreArm' + sd), L('hand' + sd), tips['hand' + sd]])[3]; const armTopo = { k: fit.topoK ?? 1.4, b: fit.topoB ?? 0.07, w: fit.topoW ?? 0.05 };
    const wristS = arcs([L('upperArm' + sd), L('foreArm' + sd), L('hand' + sd)])[2]; const handK = fit.handR ?? 1, handS = fit.handS ?? 0.03; const tipY = tips['hand' + sd][1]; // the paw is much thinner than the sleeve: the robe flank / skirt beside a hanging hand must not be taken by the arm
    limb([L('upperArm' + sd), L('foreArm' + sd), L('hand' + sd), tips['hand' + sd]], ['upperArm' + sd, 'foreArm' + sd, 'hand' + sd], rad.arm, null, { root: 0.07, bw: [0.03, 0.025], shift: [0, fit.legacyArm ? 0 : (fit.cuffShift ?? 0.03)], noOut: (s) => !fit.legacyArm && s > wristS, gate: fit.armGateY === undefined ? undefined : (q) => sstep(fit.armGateY - 0.05, fit.armGateY, q[1]), /* T / A bodies: robe hem / skirt below the paw tip is never arm */ sharp: (s) => sstep(wristS + handS - 0.01, wristS + handS + 0.015, s), e0: fit.pawE0, e1: fit.pawE1, rScale: (s) => 1 - (1 - handK) * sstep(wristS + handS, wristS + handS + 0.025, s), gate: (q, s) => sstep(tipY - 0.055, tipY - 0.005, q[1]) * (ex && !fit.legacyArm ? 1 - sstep(armTopo.k * Math.abs(sTip - s) + armTopo.b, armTopo.k * Math.abs(sTip - s) + armTopo.b + armTopo.w, ex['g' + sd]) : 1) });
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


/** sleeve / armpit / flank skinning (post pass on the raw per-vertex weights, before the smoothing rounds).
 *  The robe sleeve is a few big triangles, the sleeve and the flank of the robe are one welded shell, so any Euclidean membership either leaves half the sleeve on the chest (a flat cape when the arm goes up) or tears the flank.
 *  Instead: the CORE of the arm (vertices that already belong to the tube by >= coreMin) is made rigid (arm total -> 1, the split along upperArm / foreArm / hand kept), and the arm influence then fades out over the SURFACE distance
 *  (Dijkstra over the welded edges, so it follows the cloth, not the air) into the flank / shoulder cap / chest: the drape that follows a raised arm, with no long thin triangle between a rigid sleeve and a fixed flank. */
export function armSkin(W, wd, adj, J, fit, o = {}) {
  const nb = BONES.length; const Rf = o.fall ?? fit.armFall ?? 0.16; const coreMin = o.coreMin ?? 0.5; const n = wd.count; const tips = jointsOf(fit).tips;
  for (const sd of ['L', 'R']) {
    const ids = ['upperArm', 'foreArm', 'hand'].map((b) => BONE_INDEX[b + sd]); const sh = J['upperArm' + sd];
    const poly = [J['upperArm' + sd], J['foreArm' + sd], J['hand' + sd], tips['hand' + sd]]; const wristS = arcs(poly)[2];
    const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = ids.reduce((t, k) => t + W[i][k], 0);
    // strict core: already (mostly) the arm AND close to the arm axis. The gusset / flank right beside the sleeve is "mostly the arm" in the Euclidean tube but is cloth of the torso: it is NOT rigid, it fades with the surface distance
    const dAx = new Float64Array(n); const sAx = new Float64Array(n); for (let i = 0; i < n; i++) { const r = onPoly(poly, [wd.pos[i * 3], wd.pos[i * 3 + 1], wd.pos[i * 3 + 2]]); dAx[i] = r.d; sAx[i] = r.s; }
    const Rc = o.coreR ?? fit.armCoreR ?? 0.06; const seeds = []; for (let i = 0; i < n; i++) if (a[i] >= coreMin && dAx[i] <= Rc * (sAx[i] > wristS - 0.03 ? 1.4 : 1)) seeds.push(i); const src = new Int32Array(n).fill(-1); const g = surfaceDist(adj, seeds, Rf, src);
    const isCore = new Uint8Array(n); for (const i of seeds) isCore[i] = 1;
    const Rp = o.pawFall ?? fit.pawFall ?? 0.0001; const gp = surfaceDist(adj, seeds.filter((i) => sAx[i] > wristS - 0.02), Rp); // the robe seam that touches the paw: it follows the paw with a short fade (a 1 cm seam stretched to 10 cm is a sliver)
    for (let i = 0; i < n; i++) {
      const y = wd.pos[i * 3 + 1]; let T;
      if (isCore[i]) T = 1; else { if (g[i] > Rf) T = 0; else { const gate = 1 - sstep(sh[1] + (o.capLo ?? 0.0), sh[1] + (o.capHi ?? 0.09), y); const el = J['foreArm' + sd][1]; const low = Math.max(sstep(el - (o.lowA ?? 0.1), el + (o.lowB ?? 0.0), y), gp[i] <= Rp ? 1 - sstep(0, Rp, gp[i]) : 0, 1 - sstep(o.nearA ?? fit.nearA ?? 0.06, o.nearB ?? fit.nearB ?? 0.08, dAx[i])); const Tg = (1 - sstep(o.plateau ?? 0.0, Rf, g[i])) * gate; T = Tg * low > a[i] ? Tg * low : a[i] > Tg ? Tg : a[i]; } if (o.down === false && a[i] > T) T = a[i]; }
      if (Math.abs(T - a[i]) < 1e-6) continue; const w = W[i];
      if (T > a[i]) { const body = 1 - a[i]; if (a[i] > 0.05) { const f = T / a[i]; for (const k of ids) w[k] *= f; } else { const sw = src[i] >= 0 ? ids.map((k) => W[src[i]][k]) : [1, 0, 0]; const sl = sw.reduce((t, x) => t + x, 0) || 1; ids.forEach((k, q) => (w[k] += ((T - a[i]) * sw[q]) / sl)); } const sc = body > 1e-6 ? (1 - T) / body : 0; for (let b = 0; b < nb; b++) if (!ids.includes(b)) w[b] *= sc; }
      else { // fewer arm, the freed share goes to the body column bone of that height
        const give = a[i] - T; const f = a[i] > 1e-9 ? T / a[i] : 0; for (const k of ids) w[k] *= f; const cb = y > J.chest[1] - 0.03 ? 'chest' : y > J.spine[1] ? 'spine' : 'hips'; w[BONE_INDEX[cb]] += give; }
    }
    // fan relief: the robe flank is a fan of long thin triangles from a few vertices beside the paw down to the hem; the apex must not ride the arm (a 15 cm move stretches the fan into a spike), so an arm-heavy vertex with a long edge to a body vertex lets go in proportion to that edge
    const Lf0 = o.fanLo ?? fit.fanLo ?? 0.03, Lf1 = o.fanHi ?? fit.fanHi ?? 0.11, fanK = o.fanK ?? fit.fanK ?? 0.9; if (fanK > 0) {
      const aa = new Float64Array(n); for (let i = 0; i < n; i++) aa[i] = ids.reduce((t, k) => t + W[i][k], 0); const rel = new Float64Array(n);
      for (let i = 0; i < n; i++) { if (aa[i] < 0.3) continue; let lm = 0; for (const [j, l] of adj[i]) if (aa[i] - aa[j] > 0.5 && l > lm) lm = l; rel[i] = fanK * sstep(Lf0, Lf1, lm); }
      for (let i = 0; i < n; i++) { if (rel[i] <= 0) continue; const w = W[i]; const give = aa[i] * rel[i]; for (const k of ids) w[k] *= 1 - rel[i]; const y = wd.pos[i * 3 + 1]; const cb = y > J.chest[1] - 0.03 ? 'chest' : y > J.spine[1] ? 'spine' : 'hips'; w[BONE_INDEX[cb]] += give; }
    }
  }
}

/** whole mesh: returns { joints: Uint8Array(4n), weights: Float32Array(4n) } per ORIGINAL vertex (seam duplicates identical) */
export function computeWeights(m, fit, o = {}) {
  const nb = BONES.length; const { J } = jointsOf(fit); const rad = { ...RADII, ...(fit.radii ?? {}) };
  const wd = weld(m.position, 2e-4); const adj = adjacency(wd.wid, wd.count, wd.pos, m.index); const nrm = weldedNormals(wd.wid, wd.count, wd.pos, m.index);
  // geodesic distance (along the cloth) from each paw tip: a robe panel that is merely CLOSE to the paw in the air (front panel, flank, pocket) is far along the surface and must not be taken by the hand
  const gd = {}; for (const sd of ['L', 'R']) { const tp = jointsOf(fit).tips['hand' + sd]; const dd = []; for (let i = 0; i < wd.count; i++) dd.push([Math.hypot(wd.pos[i * 3] - tp[0], wd.pos[i * 3 + 1] - tp[1], wd.pos[i * 3 + 2] - tp[2]), i]); dd.sort((a, b) => a[0] - b[0]); gd[sd] = surfaceDist(adj, dd.slice(0, fit.tipSeeds ?? 8).map((x) => x[1])); }
  let W = Array.from({ length: wd.count }, (_, i) => weightAt(fit, J, [wd.pos[i * 3], wd.pos[i * 3 + 1], wd.pos[i * 3 + 2]], [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]], rad, { gL: gd.L[i], gR: gd.R[i] }));
  if (o.arm !== false && !fit.legacyArm) armSkin(W, wd, adj, J, fit, o);
  // bell drape (T / A source bodies, fit.bellR = [r0, r1]): the wide sleeve hangs BELOW the arm as a flap beside the flank; a raised arm would carry the whole flap up beside the head (long trailing triangles). Vertices farther than r0..r1 from the arm axis and below it hand their arm weight back to the body (chest / spine / hips by height).
  if (fit.bellR && fit.bind) { const [r0, r1] = fit.bellR; for (const sd of ['L', 'R']) { const ids = ['upperArm', 'foreArm', 'hand'].map((b) => BONE_INDEX[b + sd]); const tp = jointsOf(fit).tips['hand' + sd]; const poly = [J['upperArm' + sd], J['foreArm' + sd], J['hand' + sd], tp];
    for (let i = 0; i < wd.count; i++) { const w = W[i]; const a = ids.reduce((t, k) => t + w[k], 0); if (a < 0.02) continue; const p = [wd.pos[i * 3], wd.pos[i * 3 + 1], wd.pos[i * 3 + 2]]; const r = onPoly(poly, p); if (p[1] > r.q[1] - 0.005) continue; const rel = sstep(r0, r1, r.d) * (fit.bellK ?? 1); if (rel <= 0) continue; const give = a * rel; for (const k of ids) w[k] *= 1 - rel; const cb = p[1] > J.chest[1] - 0.03 ? 'chest' : p[1] > J.spine[1] ? 'spine' : 'hips'; w[BONE_INDEX[cb]] += give; } } }
  const rounds = o.smooth ?? 2, alpha = o.alpha ?? 0.4, sig = o.sigma ?? fit.smoothSigma ?? (fit.legacyArm ? 1e9 : 0.4); // bilateral: a paw that touches the robe flank in the mesh must not bleed into it
  for (let r = 0; r < rounds; r++) {
    const N = W.map((w, i) => { const nbr = adj[i]; if (!nbr.length) return w;  const out = new Float64Array(nb); let ws = 0; for (const [j, l] of nbr) { let dif = 0; const wj0 = W[j]; for (let b = 0; b < nb; b++) dif += Math.abs(w[b] - wj0[b]); const k = (1 / (l + 0.01)) * Math.exp(-((dif / 2 / sig) ** 2)); ws += k; const wj = W[j]; for (let b = 0; b < nb; b++) out[b] += k * wj[b]; } for (let b = 0; b < nb; b++) out[b] = (1 - alpha) * w[b] + alpha * (out[b] / ws); return out; });
    W = N;
  }
  const n = m.position.length / 3; const joints = new Uint8Array(n * 4), weights = new Float32Array(n * 4);
  const top = W.map((w) => { const ix = [...w.keys()].sort((a, b) => w[b] - w[a] || a - b).slice(0, 4); let s = 0; for (const i of ix) s += w[i] >= 0.015 ? w[i] : 0; if (s <= 0) { ix.length = 1; s = w[ix[0]]; } return { ix, w: ix.map((i) => (w[i] >= 0.015 ? w[i] / s : 0)) }; });
  for (let i = 0; i < n; i++) { const t = top[wd.wid[i]]; for (let k = 0; k < 4; k++) { joints[i * 4 + k] = t.ix[k] ?? 0; weights[i * 4 + k] = t.w[k] ?? 0; } }
  return { joints, weights, welded: wd, W };
}
