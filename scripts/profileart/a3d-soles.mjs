// Chunky clean boot soles for the animal GLBs (PROFILE-3D.md section 7g).   Additive, deterministic, idempotent (the material carries extras.sole).
//   node scripts/profileart/a3d-soles.mjs <in.glb> <out.glb> <animal> [--analyse]       env knobs below (all optional, per animal via a3d-bake.sh SOLE table)
// What it does: every foot (a loop of the mesh at the cut height YC) loses everything below the cut (the Tripo sole: noisy, thin, UV smeared, colour = robe / trim label)
// and gets a NEW sole built from the cut outline:  wall ring (the original loop) > rim bulge > rounded lower edge > flat bottom at y = 0, closed by an ear-clipped cap.
// All sole vertices sample ONE clean off-white texel patch of the boot atlas island (label 'fixed' in the masks) so the sole stays white under every recolour; the cuff recolour is untouched.
// Single mesh / material, atlas and masks unchanged. Afterwards re-rig:  RIG_SRC=<dir with the plain GLB> node scripts/profileart/rig/build.mjs <out> <animal>  (weights are derived from the geometry).
// env: A3D_SOLE_MASKS dir of the maskA/B/C pngs (default public/animal3d)  A3D_SOLE_YC cut height (0.028)  A3D_SOLE_FLARE rim bulge (0.0045)  A3D_SOLE_SMOOTH loop smoothing rounds for the outer rings (3)  A3D_SOLE_PATCH "u,v" fixed texel patch (auto)  A3D_SOLE_TREAD 1|0 two-tone tread plate on the underside (1)  A3D_SOLE_TREADW rim width (0.007)
import { readFileSync } from 'node:fs';
import { readGlb, writeGlb } from './rig/glb.mjs'; import { sharp, DATA } from './rig/mesh.mjs';
const [inF, outF, animal, flag] = process.argv.slice(2);
const TREAD = (process.env.A3D_SOLE_TREAD ?? '1') !== '0', TREADW = +(process.env.A3D_SOLE_TREADW ?? 0.007);
const YC = +(process.env.A3D_SOLE_YC ?? 0.028), FLARE = +(process.env.A3D_SOLE_FLARE ?? 0.0045), SMOOTH = +(process.env.A3D_SOLE_SMOOTH ?? 3);
const m = readGlb(inF);
if (m.material.extras?.sole && flag !== '--force') { console.log(animal, 'already soled'); if (outF !== inF && outF !== '-') writeGlb(outF, m, null); process.exit(0); }
const nV = m.position.length / 3; const P = m.position, N = m.normal, U = m.uv, I = m.index;

// ---- 1. clip the triangles at y = YC (keep y >= YC) -------------------------------------------------------------------------------------------------------------
const pos = [...P], nor = [...N], uv = [...U]; const idx = []; const cutKey = new Map(); const cutVerts = []; // cutVerts: vertex ids created on the plane
const mid = (a, b) => { // vertex on edge a-b at y = YC (canonical order so seam duplicates agree)
  const ya = P[a * 3 + 1], yb = P[b * 3 + 1]; let lo = a, hi = b; if (ya > yb || (ya === yb && a > b)) { lo = b; hi = a; } const k = lo * nV + hi; const key = `${lo}:${hi}`; void k;
  let v = cutKey.get(key); if (v !== undefined) return v; const t = (YC - P[lo * 3 + 1]) / (P[hi * 3 + 1] - P[lo * 3 + 1]); v = pos.length / 3;
  for (let c = 0; c < 3; c++) pos.push(c === 1 ? YC : P[lo * 3 + c] + (P[hi * 3 + c] - P[lo * 3 + c]) * t);
  const nn = [0, 1, 2].map((c) => N[lo * 3 + c] + (N[hi * 3 + c] - N[lo * 3 + c]) * t); const l = Math.hypot(...nn) || 1; nor.push(nn[0] / l, nn[1] / l, nn[2] / l);
  for (let c = 0; c < 2; c++) uv.push(U[lo * 2 + c] + (U[hi * 2 + c] - U[lo * 2 + c]) * t); cutKey.set(key, v); cutVerts.push(v); return v; };
let dropped = 0, clipped = 0;
for (let t = 0; t < I.length; t += 3) {
  const a = I[t], b = I[t + 1], c = I[t + 2]; const up = [P[a * 3 + 1] >= YC, P[b * 3 + 1] >= YC, P[c * 3 + 1] >= YC]; const k = up.filter(Boolean).length;
  if (k === 3) idx.push(a, b, c); else if (k === 0) dropped++;
  else { clipped++; const vs = [a, b, c]; const poly = []; for (let e = 0; e < 3; e++) { const p = vs[e], q = vs[(e + 1) % 3], pu = up[e], qu = up[(e + 1) % 3]; if (pu) poly.push(p); if (pu !== qu) poly.push(mid(p, q)); } for (let i = 1; i + 1 < poly.length; i++) idx.push(poly[0], poly[i], poly[i + 1]); }
}
// ---- 2. cut loops (welded by position) ------------------------------------------------------------------------------------------------------------------------
const q = (v) => `${Math.round(pos[v * 3] * 1e5)},${Math.round(pos[v * 3 + 2] * 1e5)}`; const wmap = new Map(); const wv = (v) => { const k = q(v); let a = wmap.get(k); if (!a) wmap.set(k, (a = [])); a.push(v); return k; };
const cutSet = new Set(cutVerts); const next = new Map(), prev = new Map(); const ecount = new Map();
for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; if (cutSet.has(a) && cutSet.has(b)) { const ka = wv(a), kb = wv(b); if (ka === kb) continue; const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`; ecount.set(ek, (ecount.get(ek) ?? 0) + 1); next.set(ka, kb); prev.set(kb, ka); } }
const loops = []; const seen = new Set();
for (const [s] of next) { if (seen.has(s)) continue; const L = []; let c = s; let guard = 0; while (!seen.has(c) && guard++ < 5000) { seen.add(c); L.push(c); c = next.get(c); if (c === undefined) break; } if (c === s) loops.push(L); else console.log(animal, 'WARN open chain', L.length); }
const rep = (k) => wmap.get(k)[0];
const info = loops.map((L) => { const xs = L.map((k) => pos[rep(k) * 3]), zs = L.map((k) => pos[rep(k) * 3 + 2]); let A = 0; for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length; A += xs[i] * zs[j] - xs[j] * zs[i]; } return { n: L.length, cx: xs.reduce((a, b) => a + b) / L.length, cz: zs.reduce((a, b) => a + b) / L.length, w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs), area: A / 2 }; });
console.log(animal, 'clip', { dropped, clipped, loops: info.map((i) => `n${i.n} c(${i.cx.toFixed(3)},${i.cz.toFixed(3)}) ${i.w.toFixed(3)}x${i.d.toFixed(3)} A${i.area.toFixed(5)}`) });
if (flag === '--analyse') process.exit(0);
const feet = loops.map((L, i) => ({ L, i })).filter(({ i }) => info[i].n >= 8 && Math.abs(info[i].area) > 3e-4 && Math.abs(info[i].cx) > 0.02 && Math.abs(info[i].cx) < 0.25);
if (feet.length !== 2) { console.log(animal, 'ERROR: expected 2 foot loops, got', feet.length); process.exit(2); }

// ---- 3. the clean texel patch ----------------------------------------------------------------------------------------------------------------------------------
const S = sharp(); const alb = await S(m.image).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const AW = alb.info.width, AH = alb.info.height;
const rdMask = async (f) => { const { data, info } = await S(`${process.env.A3D_SOLE_MASKS ?? DATA}/${animal}.${f}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const [MA, MB, MC] = await Promise.all([rdMask('maskA'), rdMask('maskB'), rdMask('maskC')]);
const maskMax = (u, v) => { let mx = 0; for (const M of [MA, MB, MC]) { const x = Math.min(M.w - 1, Math.floor(u * M.w)), y = Math.min(M.h - 1, Math.floor(v * M.h)); for (let c = 0; c < 3; c++) mx = Math.max(mx, M.data[(y * M.w + x) * 3 + c]); } return mx / 255; };
const px = (x, y) => { x = Math.min(AW - 1, Math.max(0, x)); y = Math.min(AH - 1, Math.max(0, y)); const o = (y * AW + x) * 3; return [alb.data[o] / 255, alb.data[o + 1] / 255, alb.data[o + 2] / 255]; };
const patchScore = (u, v, R = 5) => { const cx = Math.floor(u * AW), cy = Math.floor(v * AH); let s = [0, 0, 0], s2 = 0, n = 0, mk = 0; const cols = []; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const c = px(cx + dx, cy + dy); cols.push(c); for (let k = 0; k < 3; k++) s[k] += c[k]; n++; mk = Math.max(mk, maskMax((cx + dx + 0.5) / AW, (cy + dy + 0.5) / AH)); } const mean = s.map((x) => x / n); for (const c of cols) s2 += (c[0] - mean[0]) ** 2 + (c[1] - mean[1]) ** 2 + (c[2] - mean[2]) ** 2; return { mean, sd: Math.sqrt(s2 / n), mk }; };
let patch, cleanPool = null;
if (process.env.A3D_SOLE_PATCH) { const [pu, pv] = process.env.A3D_SOLE_PATCH.split(',').map(Number); patch = { u: pu, v: pv, ...patchScore(pu, pv) }; }
else { // candidates: UVs of the original boot-wall vertices (y 0.036 .. 0.092) of the two feet; need: no mask label (fixed), flat colour, bright
  const cand = []; for (let v = 0; v < nV; v++) { const y = P[v * 3 + 1]; if (y > 0.036 && y < 0.092 && Math.abs(P[v * 3]) > 0.02 && Math.abs(P[v * 3]) < 0.25) cand.push([U[v * 2], U[v * 2 + 1]]); }
  const sc = cand.map(([u, v]) => ({ u, v, ...patchScore(u, v) })).filter((c) => c.mk < 0.15); if (!sc.length) { console.log(animal, 'ERROR no clean patch'); process.exit(3); }
  const lum = (c) => 0.3 * c.mean[0] + 0.59 * c.mean[1] + 0.11 * c.mean[2]; const wall = sc.map(lum).sort((a, b) => a - b); const target = Math.min(0.97, wall[Math.floor(wall.length * 0.6)] + 0.02); // a little lighter than the typical boot wall, never brighter than a paper white
  cleanPool = sc.slice(); sc.sort((a, b) => a.sd - b.sd); const top = sc.slice(0, Math.max(5, Math.floor(sc.length * 0.3))); top.sort((a, b) => Math.abs(lum(a) - target) - Math.abs(lum(b) - target)); patch = top[0]; }
// second patch for the tread plate: same clean criteria, a few % darker (rubber under the cream rim)
let patchB = patch; if (TREAD) { const lumv = (c) => 0.3 * c.mean[0] + 0.59 * c.mean[1] + 0.11 * c.mean[2]; const pool = cleanPool ?? []; const tgt = lumv(patch) - 0.055; const cand = pool.filter((c) => c.sd < 0.03).sort((a, b) => Math.abs(lumv(a) - tgt) - Math.abs(lumv(b) - tgt)); if (cand.length) patchB = cand[0]; }
console.log(animal, 'sole patch', { u: +patch.u.toFixed(4), v: +patch.v.toFixed(4), rgb: patch.mean.map((x) => Math.round(x * 255)), sd: +patch.sd.toFixed(4), mask: +patch.mk.toFixed(2) });

// ---- 4. build the soles ----------------------------------------------------------------------------------------------------------------------------------------
const earcut = (pts) => { // pts [[x,z]...] simple polygon (any winding) -> triangle index triples (ear clipping)
  const n = pts.length; let A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; } const V = [...Array(n).keys()]; if (A < 0) V.reverse(); const out = [];
  const cross = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inTri = (p, a, b, c) => cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
  let guard = 0; while (V.length > 3 && guard++ < 20000) { let ear = false; for (let i = 0; i < V.length; i++) { const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length]; if (cross(a, b, c) <= 1e-12) continue; let ok = true; for (const p of V) if (p !== a && p !== b && p !== c && inTri(p, a, b, c)) { ok = false; break; } if (ok) { out.push(a, b, c); V.splice(i, 1); ear = true; break; } } if (!ear) { // degenerate: fan the rest
      for (let i = 1; i + 1 < V.length; i++) out.push(V[0], V[i], V[i + 1]); V.length = 0; break; } }
  if (V.length === 3) out.push(V[0], V[1], V[2]); return { tri: out, ccw: A > 0 }; };
const outPos = [], outNor = [], outUv = [], outIdx = []; const addV = (p, n, pt = patch) => { outPos.push(...p); outNor.push(...n); outUv.push(pt.u, pt.v); return outPos.length / 3 - 1; };
// profile (y, outward offset): 0 = wall ring (original loop), then the rim bulge, the rounded lower edge, the bottom edge ring; the cap closes at y = 0
const prof = [[YC, 0], [YC * 0.62, FLARE * 0.95], [YC * 0.25, FLARE], [0.004, FLARE * 0.55], [0, -FLARE * 0.2]];
const smoothLoop = (pts, rounds) => { let c = pts.map((p) => [...p]); for (let r = 0; r < rounds; r++) c = c.map((p, i) => { const a = c[(i + c.length - 1) % c.length], b = c[(i + 1) % c.length]; return [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25]; }); return c; };
let addedTris = 0;
for (const { L } of feet) {
  const n = L.length; let pts = L.map((k) => [pos[rep(k) * 3], pos[rep(k) * 3 + 2]]); let A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; } const ccw = A > 0; // in (x,z)
  const sm = smoothLoop(pts, SMOOTH); const outward = (arr, i) => { const a = arr[(i + n - 1) % n], b = arr[(i + 1) % n]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return ccw ? [tz, -tx] : [-tz, tx]; };
  const nrm2 = sm.map((_, i) => outward(sm, i)); const nrm2s = smoothLoop(nrm2, 2).map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  // rings >= 1 keep every second loop vertex (tri budget, and the decimation smooths the Tripo noise): ring 0 = all n wall vertices, ring r = m vertices
  const sel = []; for (let i = 0; i < n; i += 2) sel.push(i); const m2 = sel.length;
  const rings = prof.map(([y, off], r) => (r === 0 ? L.map((k, i) => [pos[rep(k) * 3], y, pos[rep(k) * 3 + 2]]) : sel.map((i) => { const base = r <= 1 ? [pts[i][0] * (1 - r) + sm[i][0] * r, pts[i][1] * (1 - r) + sm[i][1] * r] : sm[i]; return [base[0] + nrm2s[i][0] * off, y, base[1] + nrm2s[i][1] * off]; })));
  const o2 = (r, j) => (r === 0 ? nrm2s[j] : nrm2s[sel[j]]);
  const ringNor = prof.map((_, r) => rings[r].map((p, j) => { const o = o2(r, j); const pa = prof[Math.max(0, r - 1)], pb = prof[Math.min(prof.length - 1, r + 1)]; let nx = -(pb[0] - pa[0]), ny = pb[1] - pa[1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; // (outward, y) in the profile plane
    if (r === 0) { const w = wmap.get(L[j]); let s = [0, 0, 0]; for (const vv of w) { s[0] += nor[vv * 3]; s[1] += nor[vv * 3 + 1]; s[2] += nor[vv * 3 + 2]; } const ll = Math.hypot(...s) || 1; return [s[0] / ll, s[1] / ll, s[2] / ll]; } return [o[0] * nx, ny, o[1] * nx]; }));
  const ids = rings.map((ring, r) => ring.map((p, j) => addV(p, ringNor[r][j])));
  const part = [];
  // band 0 -> 1: zip the n wall vertices onto the m2 ring vertices
  for (let k = 0; k < m2; k++) { const i0 = sel[k], i1 = k + 1 < m2 ? sel[k + 1] : n; const top = ids[0], bot = ids[1]; for (let j = i0; j < i1; j++) part.push(top[j % n], top[(j + 1) % n], bot[k]); part.push(top[i1 % n], bot[(k + 1) % m2], bot[k]); }
  for (let r = 1; r + 1 < prof.length; r++) for (let j = 0; j < m2; j++) { const j2 = (j + 1) % m2; const a = ids[r][j], b = ids[r][j2], c = ids[r + 1][j], d = ids[r + 1][j2]; part.push(a, b, c, b, d, c); }
  const lastR = rings[prof.length - 1]; const flatN = [0, -1, 0]; let capRing;
  const capStart0 = part.length; let rimEnd = capStart0; // everything below is flat bottom (normal -y): rim band + cap
  if (TREAD) { // rim band at y = 0 (patch A) from the bottom-edge ring to an inset ring, then the plate (patch B)
    const ins = (i) => { const o = nrm2s[sel[i]]; const b = lastR[i]; return [b[0] - o[0] * TREADW, 0, b[2] - o[1] * TREADW]; };
    const rimOut = lastR.map((p) => addV(p, flatN)); const rimIn = lastR.map((p, i) => addV(ins(i), flatN)); for (let j = 0; j < m2; j++) { const j2 = (j + 1) % m2; part.push(rimOut[j], rimOut[j2], rimIn[j], rimOut[j2], rimIn[j2], rimIn[j]); }
    rimEnd = part.length; capRing = lastR.map((p, i) => ins(i)); var capPatch = patchB;
  } else { capRing = lastR; var capPatch = patch; }
  const last = capRing.map((p) => [p[0], p[2]]); const { tri } = earcut(last); const capIds = last.map((p) => addV([p[0], 0, p[1]], flatN, capPatch)); const capStart = rimEnd; for (let t = 0; t < tri.length; t += 3) part.push(capIds[tri[t]], capIds[tri[t + 1]], capIds[tri[t + 2]]);
  // winding: majority vote of the face normal against the stored normals, separately for the side bands and the cap
  const vote = (from, to) => { let pos_ = 0, neg = 0; for (let t = from; t < to; t += 3) { const a = part[t], b = part[t + 1], c = part[t + 2]; const A = (k) => outPos[a * 3 + k], B = (k) => outPos[b * 3 + k], C = (k) => outPos[c * 3 + k]; const e1 = [0, 1, 2].map((k) => B(k) - A(k)), e2 = [0, 1, 2].map((k) => C(k) - A(k)); const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const sn = [0, 1, 2].map((k) => outNor[a * 3 + k] + outNor[b * 3 + k] + outNor[c * 3 + k]); (f[0] * sn[0] + f[1] * sn[1] + f[2] * sn[2] > 0 ? pos_++ : neg++); } return neg > pos_; };
  const flip = (from, to) => { for (let t = from; t < to; t += 3) { const x = part[t + 1]; part[t + 1] = part[t + 2]; part[t + 2] = x; } };
  const sideBad = vote(0, capStart0), rimBad = rimEnd > capStart0 && vote(capStart0, rimEnd), capBad = vote(capStart, part.length); if (sideBad) flip(0, capStart0); if (rimBad) flip(capStart0, rimEnd); if (capBad) flip(capStart, part.length);
  for (const v of part) outIdx.push(v); addedTris += part.length / 3;
}
// ---- 5. assemble: drop the unreferenced original vertices (below the cut), append the new geometry -------------------------------------------------------------
const used = new Int32Array(pos.length / 3).fill(-1); const fp = [], fn = [], fu = [], fi = []; const take = (v) => { if (used[v] < 0) { used[v] = fp.length / 3; fp.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); fn.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); fu.push(uv[v * 2], uv[v * 2 + 1]); } return used[v]; };
for (let t = 0; t < idx.length; t++) fi.push(take(idx[t])); const base = fp.length / 3; fp.push(...outPos); fn.push(...outNor); fu.push(...outUv); for (const v of outIdx) fi.push(base + v);
const res = { position: Float32Array.from(fp), normal: Float32Array.from(fn), uv: Float32Array.from(fu), index: (fp.length / 3 > 65535 ? Uint32Array : Uint16Array).from(fi), image: m.image, imageMime: m.imageMime, material: { ...m.material, extras: { ...(m.material.extras ?? {}), sole: { u: +patch.u.toFixed(5), v: +patch.v.toFixed(5), ...(TREAD ? { u2: +patchB.u.toFixed(5), v2: +patchB.v.toFixed(5) } : {}), yc: YC } } } };
console.log(animal, 'tris', I.length / 3, '->', fi.length / 3, '(+', addedTris, 'sole, -', dropped, 'dropped ) verts', nV, '->', fp.length / 3);
// orientation check: bottom cap normal must point down, wall normals outward (area-weighted face normals vs stored normals)
let bad = 0, tot = 0; for (let t = base ? idx.length : 0; t < fi.length; t += 3) { const a = fi[t], b = fi[t + 1], c = fi[t + 2]; const e1 = [0, 1, 2].map((k) => res.position[b * 3 + k] - res.position[a * 3 + k]), e2 = [0, 1, 2].map((k) => res.position[c * 3 + k] - res.position[a * 3 + k]); const fnv = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const sn = [0, 1, 2].map((k) => res.normal[a * 3 + k] + res.normal[b * 3 + k] + res.normal[c * 3 + k]); if (fnv[0] * sn[0] + fnv[1] * sn[1] + fnv[2] * sn[2] < 0) bad++; tot++; }
console.log(animal, 'sole triangles wound against their normals:', bad, '/', tot);
writeGlb(outF, res, null);
