// Sleeve MESH CUT (rig build step, deterministic, generic for all animals). The robe sleeve, the flank and the paw are ONE welded shell, so no weighting can stop the sleeve from dragging the flank (or the paw
// from dragging the cuff) when the arm rises. This splits that shell into sub-surfaces by DUPLICATING vertices along the seams (same position / uv / normal / recolour mask, so the rest pose is pixel-identical):
//   groups   T = torso (everything else, incl. the flank beside the sleeve), SL / SR = the cloth of the left / right sleeve, HL / HR = the paw (non-cloth tris of the arm)
//   weights  T copies carry NO arm bone (chest / spine / hips only), sleeve + paw copies are rigid on the arm chain (the existing upperArm / foreArm / hand split is kept)
//   caps     every open seam loop is closed with a small flat fan (own vertices, uv of a robe texel next to the loop, so the recolour mask still says "robe"): the armpit / sleeve root never shows the background when the arm is raised
// Everything is appended after the original vertices; the glb records material.extras.sleevecut = { n, tris, dup } so uncut() restores the original mesh exactly (a rebuild from an already cut glb is idempotent).
import { BONES, BONE_INDEX } from './skeleton.mjs';
import { weld, adjacency } from './mesh.mjs';
import { computeWeights, surfaceDist, onPoly, arcs } from './weights.mjs';
import { jointsOf } from './skeleton.mjs';

/** the original (uncut) mesh of a glb that was cut before (same object when it was not) */
export function uncut(m) {
  const X = m.material.extras?.sleevecut; if (!X) return m; const n = X.n, D = X.dup.length; const map = (i) => (i < n ? i : X.dup[i - n]);
  const index = new m.index.constructor(X.tris * 3); for (let k = 0; k < index.length; k++) index[k] = map(m.index[k]);
  const { sleevecut, ...extras } = m.material.extras; const material = { ...m.material, extras }; if (!Object.keys(extras).length) delete material.extras;
  void D; return { ...m, position: m.position.slice(0, n * 3), normal: m.normal.slice(0, n * 3), uv: m.uv.slice(0, n * 2), index, material };
}
const top4 = (w) => { const ix = [...w.keys()].sort((a, b) => w[b] - w[a] || a - b).slice(0, 4); let s = 0; for (const i of ix) s += w[i] >= 0.015 ? w[i] : 0; if (s <= 0) { ix.length = 1; s = w[ix[0]]; } return { ix, w: ix.map((i) => (w[i] >= 0.015 ? w[i] / s : 0)) }; };

/** m: UNCUT mesh (glb.mjs shape), labels: region id per vertex (mesh.mjs regionLabels). returns { m: cut mesh, joints, weights, stats } or null when the animal keeps its legacy arms */
export function buildSkin(m, fit, labels, o = {}) {
  const base = computeWeights(m, fit, o); const { W, welded: wd } = base; const n = m.position.length / 3, nt = m.index.length / 3, nb = BONES.length;
  const cut = o.cut !== false && !fit.legacyArm;
  if (!cut) return { m, joints: base.joints, weights: base.weights, stats: { cut: false } };
  const armIds = { 1: ['upperArmL', 'foreArmL', 'handL'].map((b) => BONE_INDEX[b]), 2: ['upperArmR', 'foreArmR', 'handR'].map((b) => BONE_INDEX[b]) }; const allArm = new Set([...armIds[1], ...armIds[2]]);
  const raw = computeWeights(m, fit, { arm: false, smooth: 0 }).W; // classification uses the raw tube membership (the whole bell sleeve), the weights below use the final ones
  const arm = (i, s) => armIds[s].reduce((t, k) => t + raw[wd.wid[i]][k], 0);
  const cloth = (i) => labels[i] === 1 || labels[i] === 2;
  const adj = adjacency(wd.wid, wd.count, wd.pos, m.index); const { J, tips } = jointsOf(fit); const side = new Uint8Array(n); const thr = o.armMin ?? fit.cutMin ?? 0.5; const Kg = fit.topoK ?? 1.4, Bg = fit.topoB ?? 0.07, slack = o.slack ?? fit.cutSlack ?? 0, Rmax = o.rMax ?? fit.cutR ?? 0.13;
  for (const s of [1, 2]) { const S = s === 1 ? 'L' : 'R'; const poly = [J['upperArm' + S], J['foreArm' + S], J['hand' + S], tips['hand' + S]]; const sTip = arcs(poly)[3]; const wristS = arcs(poly)[2]; const tp = tips['hand' + S]; const dd = []; for (let i = 0; i < wd.count; i++) dd.push([Math.hypot(wd.pos[i * 3] - tp[0], wd.pos[i * 3 + 1] - tp[1], wd.pos[i * 3 + 2] - tp[2]), i]); dd.sort((a, b) => a[0] - b[0]); const g = surfaceDist(adj, dd.slice(0, 8).map((x) => x[1]));
    for (let i = 0; i < n; i++) { const w = wd.wid[i]; const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]]; if (cloth(i)) { const r = onPoly(poly, p); const rx = p[0] - fit.x0, rz = p[2]; const rl = Math.hypot(rx, rz) || 1; const outw = (m.normal[i * 3] * rx + m.normal[i * 3 + 2] * rz) / rl; if (outw >= (o.nOut ?? fit.cutNOut ?? -9) && r.d <= Rmax && r.s <= wristS + (o.cuffEnd ?? 0.06) && p[1] <= J['upperArm' + S][1] + (o.capY ?? 0.05) && g[w] <= Kg * Math.abs(sTip - r.s) + Bg + slack) side[i] = s; } else { const r = onPoly(poly, p); if (arm(i, s) >= thr || (r.d <= (o.pawR ?? fit.pawR2 ?? 0.1) && r.s >= wristS - 0.03 && g[w] <= (o.pawG ?? fit.pawG ?? 0.25))) side[i] = s; } } }
  // triangle groups: 0 torso, 1 / 2 sleeve cloth L / R, 3 / 4 paw L / R
  const grp = new Uint8Array(nt); for (let t = 0; t < nt; t++) { const v = [m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]]; let g = 0; for (const s of [1, 2]) { if (v.filter((i) => side[i] === s).length >= 2) g = v.filter(cloth).length >= 2 ? s : s + 2; } grp[t] = g; }
  { const tk = new Map(); const ek = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`); for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const k = ek(wd.wid[m.index[t * 3 + e]], wd.wid[m.index[t * 3 + (e + 1) % 3]]); if (!tk.has(k)) tk.set(k, []); tk.get(k).push(t); }
    const nbr = Array.from({ length: nt }, () => []); for (const l of tk.values()) if (l.length === 2) { nbr[l[0]].push(l[1]); nbr[l[1]].push(l[0]); }
    for (let it = 0; it < (o.smoothTris ?? 3); it++) { const ng = Uint8Array.from(grp); for (let t = 0; t < nt; t++) { const c = {}; for (const u of nbr[t]) c[grp[u]] = (c[grp[u]] ?? 0) + 1; for (const [g, k] of Object.entries(c)) if (+g !== grp[t] && k >= 2 && k > (c[grp[t]] ?? 0)) ng[t] = +g; } grp.set(ng); } }
  // long thin triangles (a flank fan reaching up to the sleeve) must not join the sleeve: they would stretch into spikes when the arm moves
  { const Lm = o.maxEdge ?? fit.cutMaxEdge ?? 0.09; const el = (a, b) => Math.hypot(m.position[a * 3] - m.position[b * 3], m.position[a * 3 + 1] - m.position[b * 3 + 1], m.position[a * 3 + 2] - m.position[b * 3 + 2]); for (let t = 0; t < nt; t++) if (grp[t]) { const a = m.index[t * 3], b = m.index[t * 3 + 1], c = m.index[t * 3 + 2]; if (Math.max(el(a, b), el(b, c), el(c, a)) > Lm) grp[t] = 0; } }
  // copies: a vertex used by several groups gets one vertex per group (the first group keeps the original index)
  const used = Array.from({ length: n }, () => []); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const i = m.index[t * 3 + k]; if (!used[i].includes(grp[t])) used[i].push(grp[t]); }
  const copy = new Map(); const dup = []; const vg = []; for (let i = 0; i < n; i++) { used[i].sort((a, b) => a - b); used[i].forEach((g, q) => { if (q === 0) { copy.set(i * 8 + g, i); vg[i] = g; } else { const id = n + dup.length; copy.set(i * 8 + g, id); dup.push(i); vg[id] = g; } }); }
  const N2 = n + dup.length; const index = []; for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) index.push(copy.get(m.index[t * 3 + k] * 8 + grp[t]));
  const pos = [...m.position.slice(0, n * 3)], nor = [...m.normal.slice(0, n * 3)], uv = [...m.uv.slice(0, n * 2)]; const orig = []; for (let i = 0; i < n; i++) orig[i] = i;
  for (const i of dup) { for (let c = 0; c < 3; c++) { pos.push(m.position[i * 3 + c]); nor.push(m.normal[i * 3 + c]); } uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); orig.push(i); }
  const el = { 1: 'foreArmL', 2: 'foreArmR' }; const colOf = (y) => (y > fit.chestY - 0.03 ? 'chest' : y > fit.spineY ? 'spine' : 'hips');
  // shoulder / armpit blend: near and above the shoulder joint the copies of a seam vertex keep the ORIGINAL (shared) weights, so the sleeve root can not open a hole in the shoulder line; the cut opens fully below the armpit
  const shY = fit.arm.shoulder[1]; const cTop = o.blendTop ?? fit.blendTop ?? 0.0, cBot = o.blendBot ?? fit.blendBot ?? 0.1; const keep = (y) => { const t = Math.min(1, Math.max(0, (y - (shY - cBot)) / (cBot + cTop))); return t * t * (3 - 2 * t); };
  const mixW = (a, b, k) => { const r = new Float64Array(nb); for (let q = 0; q < nb; q++) r[q] = a[q] * (1 - k) + b[q] * k; return r; };
  const wOf = (i, g) => { const sep = wSep(i, g); const k = keep(m.position[i * 3 + 1]); return k > 0 ? mixW(sep, W[wd.wid[i]], k) : sep; };
  const wSep = (i, g) => { // full weight vector of vertex i for group g
    const f = Float64Array.from(W[wd.wid[i]]); const y = m.position[i * 3 + 1];
    if (g === 0) { let give = 0; for (const k of allArm) { give += f[k]; f[k] = 0; } f[BONE_INDEX[colOf(y)]] += give; return f; }
    const s = g <= 2 ? g : g - 2; const ids = armIds[s]; const a = ids.reduce((t, k) => t + f[k], 0); const g2 = new Float64Array(nb);
    if (a > 0.05) for (const k of ids) g2[k] = f[k] / a; else g2[ids[g >= 3 ? 2 : (y > fit.arm.elbow[1] ? 0 : 1)]] = 1; return g2; };
  const wv = []; for (let id = 0; id < N2; id++) wv[id] = wOf(orig[id], vg[id] ?? 0);
  // seams + caps
  const key = (a, b) => `${a},${b}`; const edgeG = new Map(); for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = wd.wid[m.index[t * 3 + e]], b = wd.wid[m.index[t * 3 + (e + 1) % 3]]; if (a === b) continue; const k = key(a, b); if (!edgeG.has(k)) edgeG.set(k, new Set()); edgeG.get(k).add(grp[t]); }
  const seam = Array.from({ length: 5 }, () => []); for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const ia = m.index[t * 3 + e], ib = m.index[t * 3 + (e + 1) % 3]; const a = wd.wid[ia], b = wd.wid[ib]; if (a === b) continue; const rev = edgeG.get(key(b, a)); if (rev && !rev.has(grp[t]) && rev.size) seam[grp[t]].push([a, b, copy.get(ia * 8 + grp[t]), copy.get(ib * 8 + grp[t])]); }
  const capTris = []; let caps = 0, capEdges = 0; const P = (id) => [pos[id * 3], pos[id * 3 + 1], pos[id * 3 + 2]];
  /** torso underarm panel: fill a big torso hole with a SURFACE on the body cylinder (theta, y, r around the body axis): ear clip in (theta, y), one subdivision, harmonic relaxation of (theta, y, r) from the boundary, r sunk a little (so rest stays identical), radial normals. returns false when the loop is not simple in (theta, y) */
  const cylFill = (L, vids, cap, mk, wv) => {
    const n0 = L.length; const pts = L.map((w) => P(vids.get(w))); const th = pts.map((p) => Math.atan2(p[0] - fit.x0, p[2])); let sx = 0, sz = 0; for (const t of th) { sx += Math.sin(t); sz += Math.cos(t); } const mt = Math.atan2(sx, sz);
    const T = th.map((t) => { let d = t - mt; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }); const R0 = 0.12; const U = T.map((t) => t * R0), V = pts.map((p) => p[1]), Rr = pts.map((p) => Math.hypot(p[0] - fit.x0, p[2]));
    let ord = L.map((_, i) => i); let area = 0; for (let i = 0; i < n0; i++) { const j = (i + 1) % n0; area += U[i] * V[j] - U[j] * V[i]; } if (area < 0) ord.reverse(); // CCW in (u, v) = outward normal
    // onion fill: rings shrunk toward the centroid in (theta, y) (K rings + a centre), strips between the rings, harmonic-ish radius (mean of the rim's, so the panel follows the body cylinder); robust for the ragged / non-simple holes where ear clipping makes slivers
    const K = o.fillRings ?? fit.fillRings ?? 1; let cu = 0, cv = 0, cr = 0; for (const i of ord) { cu += U[i]; cv += V[i]; cr += Rr[i]; } cu /= n0; cv /= n0; cr /= n0;
    const th2 = T.slice(), y2 = V.slice(), r2 = Rr.slice(); const ringIdx = [ord.slice()]; for (let k = 1; k <= K; k++) { const f = 1 - k / (K + 1); const ids = []; for (const i of ord) { th2.push((cu + (U[i] - cu) * f) / R0); y2.push(cv + (V[i] - cv) * f); r2.push(Rr[i] * f + cr * (1 - f)); ids.push(th2.length - 1); } ringIdx.push(ids); }
    th2.push(cu / R0); y2.push(cv); r2.push(cr); const ctr0 = th2.length - 1; const t2 = [];
    for (let k = 0; k < K; k++) { const A = ringIdx[k], B = ringIdx[k + 1]; for (let q = 0; q < n0; q++) { const q1 = (q + 1) % n0; t2.push([A[q], A[q1], B[q1]], [A[q], B[q1], B[q]]); } }
    { const A = ringIdx[K]; for (let q = 0; q < n0; q++) t2.push([A[q], A[(q + 1) % n0], ctr0]); }
    // rim ring vertex ids: ring 0 holds ord order (ring0[q] = th2 index of the loop point ord[q]); the loop points are 0..n0-1 in L order
    const snk = o.fillSink ?? fit.fillSink ?? 0.05; const NBc = [0, 0, 0]; const id2 = []; const ringW = new Float64Array(nb); for (const w of L) for (let b = 0; b < nb; b++) ringW[b] += wv[vids.get(w)][b] / n0;
    for (let i = 0; i < th2.length; i++) { if (i < n0) { id2[i] = cap.get(L[i]); continue; } const t = mt + th2[i], r = Math.max(0.02, r2[i] - snk); const id = mk([fit.x0 + Math.sin(t) * r, y2[i], Math.cos(t) * r], ringW); nor[id * 3] = Math.sin(t); nor[id * 3 + 1] = 0; nor[id * 3 + 2] = Math.cos(t); id2[i] = id; }
    for (let i = 0; i < n0; i++) { const id = id2[i]; const t = mt + th2[i]; pos[id * 3] = pts[i][0]; pos[id * 3 + 1] = pts[i][1]; pos[id * 3 + 2] = pts[i][2]; nor[id * 3] = Math.sin(t); nor[id * 3 + 1] = 0; nor[id * 3 + 2] = Math.cos(t); } // the ring stays exactly on the rim (no slit); only the inside sinks
    for (const [a, b, c] of t2) capTris.push([id2[a], id2[b], id2[c]]); void NBc; return true; };

  for (let g = 0; g < 5; g++) { const E = seam[g]; if (!E.length) continue; const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }; for (const [a, b] of E) { if (!par.has(a)) par.set(a, a); if (!par.has(b)) par.set(b, b); par.set(find(a), find(b)); }
    const comps = new Map(); for (const e of E) { const r = find(e[0]); if (!comps.has(r)) comps.set(r, []); comps.get(r).push(e); }
    for (const es of comps.values()) { if (es.length < 3) continue; const vids = new Map(); const nxt = new Map(); for (const [a, b, ca, cb] of es) { vids.set(a, ca); vids.set(b, cb); if (!nxt.has(a)) nxt.set(a, []); nxt.get(a).push(b); } let cx = 0, cy = 0, cz = 0; for (const c of vids.values()) { const p = P(c); cx += p[0]; cy += p[1]; cz += p[2]; } cx /= vids.size; cy /= vids.size; cz /= vids.size;
      // flat uv + normal: the group's robe texel (label 1; any texel of the group for the paw) nearest to the loop
      let best = -1, bd = 1e9; for (let id = 0; id < N2; id++) { if (vg[id] !== g) continue; if (g < 3 && labels[orig[id]] !== 1) continue; const p = P(id); const d = (p[0] - cx) ** 2 + (p[1] - cy) ** 2 + (p[2] - cz) ** 2; if (d < bd) { bd = d; best = id; } } if (best < 0) continue;
      const U = [uv[best * 2], uv[best * 2 + 1]]; const NB0 = (() => { const q = [nor[best * 3], nor[best * 3 + 1] + 0.9, nor[best * 3 + 2]]; const l = Math.hypot(...q) || 1; return q.map((x) => x / l); })(); const mk = (p, w) => { const id = pos.length / 3; pos.push(...p); nor.push(...NB0); uv.push(...U); wv[id] = w; orig[id] = -1; vg[id] = g; return id; };
      const sink = g === 0 ? (o.capSink ?? fit.capSink ?? 0.04) : 0; // caps sit a little INSIDE the body (toward the body axis): a flat chord across a curved hole must not show at rest
      const cap = new Map(); const apoly = g === 1 || g === 2 ? (({ J, tips }) => [J['upperArm' + (g === 1 ? 'L' : 'R')], J['foreArm' + (g === 1 ? 'L' : 'R')], J['hand' + (g === 1 ? 'L' : 'R')], tips['hand' + (g === 1 ? 'L' : 'R')]])(jointsOf(fit)) : null; const shrink = o.capShrink ?? fit.capShrink ?? 0.3;
      const bm = new Map(); if (apoly) for (let id = 0; id < N2; id++) { if (vg[id] !== g || !cloth(orig[id])) continue; const pp = P(id); const bk = Math.floor(onPoly(apoly, pp).s / 0.04); const e = bm.get(bk) ?? [0, 0, 0, 0]; e[0] += pp[0]; e[1] += pp[1]; e[2] += pp[2]; e[3]++; bm.set(bk, e); }
      for (const [a, c] of vids) { const p = P(c); if (apoly) { const bk = Math.floor(onPoly(apoly, p).s / 0.04); let e = bm.get(bk); if (!e) { let bd2 = 1e9; for (const [k2, v] of bm) if (Math.abs(k2 - bk) < bd2) { bd2 = Math.abs(k2 - bk); e = v; } } if (e) for (let k = 0; k < 3; k++) { const mk0 = e[k] / e[3]; p[k] = mk0 + (p[k] - mk0) * shrink; } } else if (sink) { const dx = p[0] - fit.x0, dz = p[2]; const r = Math.hypot(dx, dz) || 1; const d = Math.min(sink, r * 0.6); p[0] -= (dx / r) * d; p[2] -= (dz / r) * d; } cap.set(a, mk(p, wv[c])); }
      // chain the directed seam edges into loops, triangulate each (ear clipping in its best-fit plane, reversed so the cap closes the hole), most-convex fallback
      const left = new Map([...nxt].map(([k, v]) => [k, [...v]])); const loops = []; for (const [a0] of nxt) { while (left.get(a0)?.length) { const loop = [a0]; let a = a0; for (let guard = 0; guard < 5000; guard++) { const l = left.get(a); if (!l?.length) break; const b = l.shift(); if (b === a0) break; loop.push(b); a = b; } if (loop.length >= 3) loops.push(loop); } }
      for (const L of loops) { if ((g === 1 || g === 2) && cy < fit.arm.wrist[1] + (o.lowCap ?? 0.03)) continue; if (g === 0 && L.length >= (o.fillMin ?? 5) && cylFill(L, vids, cap, mk, wv)) { caps++; capEdges += L.length; continue; } const poly = L.slice().reverse(); const pts = poly.map((w) => P(vids.get(w))); let nx = 0, ny = 0, nz = 0; for (let i = 0; i < pts.length; i++) { const A = pts[i], B = pts[(i + 1) % pts.length]; nx += (A[1] - B[1]) * (A[2] + B[2]); ny += (A[2] - B[2]) * (A[0] + B[0]); nz += (A[0] - B[0]) * (A[1] + B[1]); } const nl = Math.hypot(nx, ny, nz) || 1; const nrm = [nx / nl, ny / nl, nz / nl];
        const cr = (A, B, C) => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; return (u[1] * v[2] - u[2] * v[1]) * nrm[0] + (u[2] * v[0] - u[0] * v[2]) * nrm[1] + (u[0] * v[1] - u[1] * v[0]) * nrm[2]; };
        const inside = (p, A, B, C) => cr(A, B, p) >= 0 && cr(B, C, p) >= 0 && cr(C, A, p) >= 0; const idx = poly.map((_, i) => i); let guard = 0;
        while (idx.length > 3 && guard++ < 5000) { let ear = -1; for (let q = 0; q < idx.length; q++) { const i0 = idx[(q + idx.length - 1) % idx.length], i1 = idx[q], i2 = idx[(q + 1) % idx.length]; if (cr(pts[i0], pts[i1], pts[i2]) <= 1e-12) continue; let ok = true; for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; if (inside(pts[j], pts[i0], pts[i1], pts[i2])) { ok = false; break; } } if (ok) { ear = q; break; } }
          if (ear < 0) { let bq = 0, bv = -1e9; for (let q = 0; q < idx.length; q++) { const v = cr(pts[idx[(q + idx.length - 1) % idx.length]], pts[idx[q]], pts[idx[(q + 1) % idx.length]]); if (v > bv) { bv = v; bq = q; } } ear = bq; }
          const i0 = idx[(ear + idx.length - 1) % idx.length], i1 = idx[ear], i2 = idx[(ear + 1) % idx.length]; capTris.push([cap.get(poly[i0]), cap.get(poly[i1]), cap.get(poly[i2])]); idx.splice(ear, 1); }
        if (idx.length === 3) capTris.push([cap.get(poly[idx[0]]), cap.get(poly[idx[1]]), cap.get(poly[idx[2]])]); caps++; capEdges += L.length; if (process.env.CUT_DEBUG) console.error('loop g', g, 'n', L.length, 'newellArea', (nl / 2).toFixed(4), 'left', idx.length); } } }
  const total = pos.length / 3; for (const t of capTris) index.push(...t);
  // cap normals = mean face normal
  const acc = new Float64Array(total * 3); for (const [a, b, c] of capTris) { const A = P(a), B = P(b), C = P(c); const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) for (let q = 0; q < 3; q++) acc[i * 3 + q] += f[q]; }
  const joints = new Uint8Array(total * 4), weights = new Float32Array(total * 4); for (let i = 0; i < total; i++) { const t = top4(wv[i]); for (let k = 0; k < 4; k++) { joints[i * 4 + k] = t.ix[k] ?? 0; weights[i * 4 + k] = t.w[k] ?? 0; } }
  const extras = { ...(m.material.extras ?? {}), sleevecut: { n, tris: nt, dup } };
  const m2 = { ...m, position: Float32Array.from(pos), normal: Float32Array.from(nor), uv: Float32Array.from(uv), index: total > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), material: { ...m.material, extras } };
  const grpAll = Uint8Array.from([...grp, ...capTris.map(() => 5)]); return { grp: grpAll, m: m2, joints, weights, stats: { cut: true, dup: dup.length, caps, capEdges, capTris: capTris.length, groups: [0, 1, 2, 3, 4].map((g) => { let c = 0; for (const x of grp) if (x === g) c++; return c; }) } };
}
