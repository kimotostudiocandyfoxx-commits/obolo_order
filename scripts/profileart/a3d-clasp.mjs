// Cat clasp (PROFILE-3D.md section 7f): the 3D cat carries the 2D art's cherry blossom next to the pearl clasp (the other 7 animals have the pearl + tassels only). The blossom is real geometry in the Tripo mesh
// (a star of ~80 triangles that is part of the clasp UV island and sticks out beside the pearl), so no mask / texture change can hide it.
//   node scripts/profileart/a3d-clasp.mjs <in.glb> <out.glb> [x0 -0.0273] [y0 0.5575] [y1 0.65]      env: M3D_TOOLS (gltf-transform)
// 1. clasp islands = the UV islands (index-connected components) lying wholly in the front box x -0.06..0.012, y 0.4..0.62, z > 0.1 (the pearl + cords chart and the loose petal pieces);
// 2. their triangles with centroid x > x0 and y0 < y < y1 (right of the pearl, above the tassel cords) are dropped = the blossom;
// 3. the openings that this leaves (and a pentagonal crack in the hood trim that the blossom covered) are closed with ear-clipped patches over their boundary loops (front view, z of the boundary vertices);
//    each patch vertex carries one UV point = the centroid of the largest neighbouring trim / robe triangle, so the patch wears that fabric (and its mask label, i.e. the member colour).
// Deterministic; no external data. Everything else in the mesh / texture / masks is untouched.
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const [inP, outP, x0S = '-0.0273', y0S = '0.5575', y1S = '0.65'] = process.argv.slice(2); const X0 = +x0S, Y0 = +y0S, Y1 = +y1S;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(inP); const p0 = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const Pa = p0.getAttribute('POSITION'), Na = p0.getAttribute('NORMAL'), Ua = p0.getAttribute('TEXCOORD_0'); const P = Array.from(Pa.getArray()), N = Array.from(Na.getArray()), UV = Array.from(Ua.getArray()), IDX = Array.from(p0.getIndices().getArray());
const nT = IDX.length / 3, nV = P.length / 3;
const sharp = req('sharp'); const T = await sharp(Buffer.from(doc.getRoot().listMaterials()[0].getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const TW = T.info.width, TH = T.info.height, TD = T.data;
const par = Int32Array.from({ length: nV }, (_, i) => i); const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
for (let t = 0; t < nT; t++) { const a = find(IDX[t * 3]), b = find(IDX[t * 3 + 1]), c = find(IDX[t * 3 + 2]); par[b] = a; par[c] = a; }
const cen = (t) => [0, 1, 2].map((k) => (P[IDX[t * 3] * 3 + k] + P[IDX[t * 3 + 1] * 3 + k] + P[IDX[t * 3 + 2] * 3 + k]) / 3);
const bb = new Map(); for (let t = 0; t < nT; t++) { const r = find(IDX[t * 3]); const b = bb.get(r) ?? [1e9, -1e9, 1e9, -1e9, 1e9]; for (let k = 0; k < 3; k++) { const i = IDX[t * 3 + k]; b[0] = Math.min(b[0], P[i * 3]); b[1] = Math.max(b[1], P[i * 3]); b[2] = Math.min(b[2], P[i * 3 + 1]); b[3] = Math.max(b[3], P[i * 3 + 1]); b[4] = Math.min(b[4], P[i * 3 + 2]); } bb.set(r, b); }
const roots = new Set(); for (const [r, b] of bb) if (b[0] > -0.06 && b[1] < 0.012 && b[2] > 0.4 && b[3] < 0.62 && b[4] > 0.1) roots.add(r); // the clasp chart (pearl + cords) and its loose petal pieces: islands wholly inside this front box
const del = new Set(); for (let t = 0; t < nT; t++) { const c = cen(t); if (roots.has(find(IDX[t * 3])) && c[0] > X0 && c[1] > Y0 && c[1] < Y1) del.add(t); }
console.log("clasp islands", [...roots].map((r) => r + ":" + bb.get(r).map((v) => v.toFixed(3)).join("/")).join(" "), "blossom triangles dropped", del.size);
if (!del.size) throw new Error('no blossom triangles found');
// boundary loops of the KEPT mesh (vertices welded by position) that lie in the clasp box and are small: the dropped blossom leaves a wedge between pearl chart / hood trim / robe, and the blossom also hid a
// pentagonal crack of the hood trim; each such opening is closed with an ear-clipped patch (front view, z of the boundary vertices)
const key = (i) => `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`;
const dir = new Map(); const vid = new Map(); const kept = []; for (let t = 0; t < nT; t++) if (!del.has(t)) kept.push(t);
for (const t of kept) for (let k = 0; k < 3; k++) { const a = IDX[t * 3 + k], b = IDX[t * 3 + (k + 1) % 3]; const ka = key(a), kb = key(b); if (ka === kb) continue; dir.set(ka + '>' + kb, t); vid.set(ka, a); vid.set(kb, b); }
const bedges = []; for (const [e, t] of dir) { const [ka, kb] = e.split('>'); if (!dir.has(kb + '>' + ka)) bedges.push([ka, kb, t]); }
const out = new Map(); for (const [ka, kb, t] of bedges) { if (!out.has(ka)) out.set(ka, []); out.get(ka).push([kb, t]); }
const A2 = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const a = vid.get(l[i]), b = vid.get(l[(i + 1) % l.length]); s += P[a * 3] * P[b * 3 + 1] - P[b * 3] * P[a * 3 + 1]; } return s / 2; };
const BOX = [-0.06, 0.03, 0.54, 0.63]; const inBox = (k) => { const i = vid.get(k); return P[i * 3] > BOX[0] && P[i * 3] < BOX[1] && P[i * 3 + 1] > BOX[2] && P[i * 3 + 1] < BOX[3] && P[i * 3 + 2] > 0.1; };
const used = new Set(), holes = [];
for (const [ka] of out) { if (used.has(ka) || !inBox(ka)) continue; const loop = [ka], adj = []; used.add(ka); let cur = ka, closed = false; for (let g = 0; g < 200; g++) { const cand = (out.get(cur) ?? []).filter(([k]) => (k === ka && loop.length > 2) || (!used.has(k))); if (!cand.length) break; const [n, t] = cand.find(([k]) => k === ka) ?? cand[0]; adj.push(t); if (n === ka) { closed = true; break; } if (!inBox(n)) break; loop.push(n); used.add(n); cur = n; }
  if (closed && loop.length >= 3 && Math.abs(A2(loop)) > 1e-6 && Math.abs(A2(loop)) < 4e-4) holes.push({ loop, adj }); }
console.log('openings to close', holes.map((h) => `${h.loop.length}v area ${(A2(h.loop) * 1e4).toFixed(2)}e-4`).join(' | '));
const X = (i) => P[i * 3], Y = (i) => P[i * 3 + 1]; const cr = (a, b, c) => (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
const inTri = (p, a, b, c) => cr(a, b, p) >= -1e-12 && cr(b, c, p) >= -1e-12 && cr(c, a, p) >= -1e-12;
const triArea = (t) => { const a = IDX[t * 3], b = IDX[t * 3 + 1], c = IDX[t * 3 + 2]; const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]); return Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2; };
const patches = []; // {tris:[[a,b,c]], uv}
for (const h of holes) {
  let L = h.loop.map((k) => vid.get(k)); if (A2(h.loop) < 0) L = L.reverse(); const poly = L.slice(), tris = []; let guard = 0;
  while (poly.length > 3 && guard++ < 5000) { let ear = -1; for (let i = 0; i < poly.length; i++) { const a = poly[(i + poly.length - 1) % poly.length], b = poly[i], c = poly[(i + 1) % poly.length]; if (cr(a, b, c) <= 1e-12) continue; let ok = true; for (const q of poly) { if (q === a || q === b || q === c) continue; if (key(q) === key(a) || key(q) === key(b) || key(q) === key(c)) continue; if (inTri(q, a, b, c)) { ok = false; break; } } if (ok) { ear = i; break; } }
    if (ear < 0) { let bi = 0, bv = 1e9; for (let i = 0; i < poly.length; i++) { const v = Math.abs(cr(poly[(i + poly.length - 1) % poly.length], poly[i], poly[(i + 1) % poly.length])); if (v < bv) { bv = v; bi = i; } } poly.splice(bi, 1); continue; }
    const a = poly[(ear + poly.length - 1) % poly.length], b = poly[ear], c = poly[(ear + 1) % poly.length]; tris.push([a, b, c]); poly.splice(ear, 1); }
  if (poly.length === 3) tris.push([poly[0], poly[1], poly[2]]);
  // UV: centroid of the nearest kept robe-fabric triangle (lavender albedo = the robe label: blue clearly above red, not a clasp island), so the patch is recoloured like the robe next to it
  const hc = [0, 1, 2].map((k) => L.reduce((s, i) => s + P[i * 3 + k], 0) / L.length); let bt = -1, bd = 1e9;
  for (const t of kept) { if (roots.has(find(IDX[t * 3]))) continue; const c = cen(t); const d = Math.hypot(c[0] - hc[0], c[1] - hc[1], (c[2] - hc[2]) * 0.5); if (d > 0.05 || d >= bd) continue; const u = (UV[IDX[t * 3] * 2] + UV[IDX[t * 3 + 1] * 2] + UV[IDX[t * 3 + 2] * 2]) / 3, v = (UV[IDX[t * 3] * 2 + 1] + UV[IDX[t * 3 + 1] * 2 + 1] + UV[IDX[t * 3 + 2] * 2 + 1]) / 3; const o = (Math.min(TH - 1, Math.floor(v * TH)) * TW + Math.min(TW - 1, Math.floor(u * TW))) * 3; if (TD[o + 2] - TD[o] > 40 && triArea(t) > 2e-5) { bd = d; bt = t; } }
  if (bt < 0) throw new Error('no robe triangle near the opening');
  const uv = [0, 1].map((k) => (UV[IDX[bt * 3] * 2 + k] + UV[IDX[bt * 3 + 1] * 2 + k] + UV[IDX[bt * 3 + 2] * 2 + k]) / 3);
  console.log(`  patch ${L.length}v -> ${tris.length} triangles, UV ${uv.map((v) => v.toFixed(4)).join(',')} (robe triangle at ${cen(bt).map((v) => v.toFixed(3)).join(',')})`); patches.push({ tris, uv });
}
const P2 = P.slice(), N2 = N.slice(), UV2 = UV.slice(), idx = []; for (const t of kept) idx.push(IDX[t * 3], IDX[t * 3 + 1], IDX[t * 3 + 2]);
for (const { tris, uv } of patches) { const map = new Map(); const nv = (i) => { if (!map.has(i)) { map.set(i, P2.length / 3); P2.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N2.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); UV2.push(...uv); } return map.get(i); }; for (const [a, b, c] of tris) idx.push(nv(a), nv(b), nv(c)); }
console.log('triangles', nT, '->', idx.length / 3, 'vertices', nV, '->', P2.length / 3);
Pa.setArray(new Float32Array(P2)); Na.setArray(new Float32Array(N2)); Ua.setArray(new Float32Array(UV2)); p0.getIndices().setArray(P2.length / 3 < 65536 ? new Uint16Array(idx) : new Uint32Array(idx));
await io.write(outP, doc);
