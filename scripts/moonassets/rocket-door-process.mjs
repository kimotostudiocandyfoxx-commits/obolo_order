// Raw Tripo rocket-with-a-door GLB -> apps/web/public/lab/moon/rocket_door.glb
//   The door panel (the arched, quilted leaf inside the raised frame on the BACK of the hull; selected by its place in the raw model: door side = -x) is CUT OUT of the hull as its own node 'door' (front skin + a flipped
//   back skin 0.022 behind it + edge strips, so it is solid when it swings), its pivot on the hinge line (the vertical edge of the leaf on the hinge side; rotate node.rotation.y by about -100 deg to open it).
//   Behind the hole a recessed doorway 'interior' is built from the hole's own outline: walls + floor (the outline's bottom run) + a back wall, in dark lilac vertex colours (no texture, no emissive).
//   Everything is yawed so the porthole faces +z and the DOOR FACES -z (the back), origin at the centre of the pad's bottom, height 1.0. Nodes: base (pad + clouds), rocket (hull, frame, hinges, step, porthole, fins), door, interior.
//   node scripts/moonassets/rocket-door-process.mjs raw.glb out.glb [--tris 3600] [--doortris 260] [--tex 1024] [--yaw -90]   env: M3D_TOOLS
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO, Document } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, flatten, join: joinMeshes } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, out, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
const TRIS = arg('tris', 3600), DTRIS = arg('doortris', 260), TEX = arg('tex', 1024), YAW = arg('yaw', -90) * Math.PI / 180;
// the door leaf's place in the RAW model (measured from a ray-cast of the -x side, see log): centre z, half width, bottom y, top y (model coords -0.5..0.5), arch spring line
const DZ = arg('dz', -0.01), DHW = arg('dhw', 0.092), DY0 = arg('dy0', -0.152), DY1 = arg('dy1', 0.19), THICK = arg('thick', 0.022), DEPTH = arg('depth', 0.2);
const PAD_LOW = arg('padlow', 0.125), PAD_TOP = arg('padtop', 0.185), CLOUD_R = arg('cloudr', 0.3), CLOUD_Y = arg('cloudy', 0.27);
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const mat0 = doc.getRoot().listMaterials()[0];
const pos = Array.from(prim.getAttribute('POSITION').getArray()), nor = Array.from(prim.getAttribute('NORMAL').getArray()), uv = Array.from(prim.getAttribute('TEXCOORD_0').getArray()), idx = Array.from(prim.getIndices().getArray());
const before = idx.length / 3;
// ---- select the door leaf: triangles on the -x side whose centroid is inside the arch (shrunk a little so the frame stays with the hull)
const archY = DY1 - DHW; // the spring line
const inArch = (z, y) => Math.abs(z - DZ) < DHW && y > DY0 && (y <= archY || Math.hypot(z - DZ, y - archY) < DHW);
const isDoor = (t) => { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; x += pos[v * 3]; y += pos[v * 3 + 1] + 0.5 - 0.5; z += pos[v * 3 + 2]; } x /= 3; y /= 3; z /= 3; return x < -0.05 && inArch(z, y); };
// triangle adjacency by POSITION (uv seams split vertices, so index adjacency would miss neighbours): clean the selection (fill single-triangle holes, drop spurs) so the leaf has one tidy outline
const pk = (v) => `${Math.round(pos[v * 3] * 1e5)}_${Math.round(pos[v * 3 + 1] * 1e5)}_${Math.round(pos[v * 3 + 2] * 1e5)}`;
const edgeTris = new Map(); // undirected position-edge -> triangle ids
for (let t = 0; t < before; t++) for (let k = 0; k < 3; k++) { const a = pk(idx[t * 3 + k]), b = pk(idx[t * 3 + (k + 1) % 3]); const key = a < b ? `${a}|${b}` : `${b}|${a}`; (edgeTris.get(key) ?? edgeTris.set(key, []).get(key)).push(t); }
const nbrs = Array.from({ length: before }, () => []);
for (const ts of edgeTris.values()) if (ts.length === 2) { nbrs[ts[0]].push(ts[1]); nbrs[ts[1]].push(ts[0]); }
const sel = new Uint8Array(before); for (let t = 0; t < before; t++) sel[t] = isDoor(t) ? 1 : 0;
for (let it = 0; it < 6; it++) {
  const flip = [];
  for (let t = 0; t < before; t++) { const n = nbrs[t].filter((u) => sel[u]).length; if (sel[t] && n <= 1) flip.push([t, 0]); else if (!sel[t] && n >= 2 && nbrs[t].every((u) => true) && (t_near(t))) flip.push([t, 1]); }
  if (!flip.length) break; for (const [t, v] of flip) sel[t] = v;
}
function t_near(t) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; x += pos[v * 3]; y += pos[v * 3 + 1]; z += pos[v * 3 + 2]; } x /= 3; y /= 3; z /= 3; return x < -0.05 && inArch(z, y); } // only inside the (same) arch: never grows the leaf past it
const doorIdx = [], hullIdx = [];
for (let t = 0; t < before; t++) (sel[t] ? doorIdx : hullIdx).push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
// ---- compact a triangle list to its own vertex arrays, simplify it with its border locked (so the hole and the leaf keep the same outline)
const part = (ix) => {
  const map = new Map(), P = [], A = [], I = [];
  for (const v of ix) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); A.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2], uv[v * 2], uv[v * 2 + 1]); } I.push(map.get(v)); }
  return { P, A, I };
};
const simp = (m, target) => {
  if (m.I.length / 3 <= target) return m;
  const lock = new Uint8Array(m.P.length / 3);
  const [ni] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(m.I), new Float32Array(m.P), 3, new Float32Array(m.A), 5, [0.4, 0.4, 0.4, 3, 3], lock, target * 3, 0.02, ['LockBorder']);
  const map = new Map(), P = [], A = [], I = [];
  for (const v of ni) { if (!map.has(v)) { map.set(v, P.length / 3); P.push(m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2]); A.push(...m.A.slice(v * 5, v * 5 + 5)); } I.push(map.get(v)); }
  return { P, A, I };
};
const hull = simp(part(hullIdx), TRIS), door = simp(part(doorIdx), DTRIS);
// ---- the door's outline (boundary edges), chained into one loop
const canon = (m) => { const key = (v) => `${Math.round(m.P[v * 3] * 1e5)}_${Math.round(m.P[v * 3 + 1] * 1e5)}_${Math.round(m.P[v * 3 + 2] * 1e5)}`; const ids = new Map(), rep = []; const of = new Array(m.P.length / 3); for (let v = 0; v < of.length; v++) { const k = key(v); if (!ids.has(k)) { ids.set(k, rep.length); rep.push(v); } of[v] = ids.get(k); } return { of, rep }; };
const cn = canon(door);
const boundary = (m) => {
  const e = new Map(); for (let t = 0; t < m.I.length; t += 3) for (let k = 0; k < 3; k++) { const a = cn.of[m.I[t + k]], b = cn.of[m.I[t + (k + 1) % 3]]; e.set(`${a}_${b}`, [a, b]); }
  const bd = []; for (const [, [a, b]] of e) if (!e.has(`${b}_${a}`)) bd.push([a, b]);
  return bd;
};
const bd = boundary(door);
const next = new Map(); for (const [a, b] of bd) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }
// chain all loops, keep the LONGEST as the doorway outline (any inner islands are ignored); loop = representative vertex ids
let loopC = [];
{ const used = new Set(); for (const [a0] of bd) { if (used.has(a0)) continue; const l = []; let v = a0; while (v !== undefined && !used.has(v)) { used.add(v); l.push(v); const n = (next.get(v) ?? []).find((q) => !used.has(q) || q === a0); v = n; if (v === a0) break; } if (l.length > loopC.length) loopC = l; } }
const loop = loopC.map((c) => cn.rep[c]);
console.error('boundary edges', bd.length, 'door tris', door.I.length / 3, 'loop', loop.length);
// ---- build the final arrays in RAW coordinates, then transform: yaw, centre on the pad's bottom, height 1
const c = Math.cos(YAW), s = Math.sin(YAW);
const all = [...hull.P, ...door.P];
let minY = Infinity, maxY = -Infinity; for (let i = 1; i < all.length; i += 3) { minY = Math.min(minY, all[i]); maxY = Math.max(maxY, all[i]); }
const yaw = (x, z) => [x * c + z * s, -x * s + z * c];
let sx = 0, sz = 0, sn = 0; for (let i = 0; i < hull.P.length; i += 3) if (hull.P[i + 1] < minY + 0.04 * (maxY - minY)) { const [x, z] = yaw(hull.P[i], hull.P[i + 2]); sx += x; sz += z; sn++; }
const cx = sx / sn, cz = sz / sn, K = 1 / (maxY - minY);
const T = (x, y, z) => { const [a, b] = yaw(x, z); return [(a - cx) * K, (y - minY) * K, (b - cz) * K]; };
const Nrm = (nx, ny, nz) => { const [a, b] = yaw(nx, nz); return [a, ny, b]; };
const xf = (m) => { const P = [], N = [], U = []; for (let v = 0; v < m.P.length / 3; v++) { P.push(...T(m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2])); N.push(...Nrm(m.A[v * 5], m.A[v * 5 + 1], m.A[v * 5 + 2])); U.push(m.A[v * 5 + 3], m.A[v * 5 + 4]); } return { pos: P, nor: N, uv: U, idx: m.I.slice() }; };
const H = xf(hull), D = xf(door);
// ---- split the hull into base (pad + clouds) and rocket
const isBase = (t) => { let y = 0, x = 0, z = 0, ny = 0; for (let j = 0; j < 3; j++) { const v = H.idx[t * 3 + j]; y += H.pos[v * 3 + 1]; x += H.pos[v * 3]; z += H.pos[v * 3 + 2]; ny += H.nor[v * 3 + 1]; } y /= 3; x /= 3; z /= 3; ny /= 3; const r = Math.hypot(x, z); return y < PAD_LOW || (r > CLOUD_R && y < CLOUD_Y) || (y < PAD_TOP && ny > 0.55); };
const subset = (src, want) => { const map = new Map(), o = { pos: [], nor: [], uv: [], idx: [] }; for (let t = 0; t < src.idx.length / 3; t++) { if (isBase(t) !== want) continue; for (let j = 0; j < 3; j++) { const v = src.idx[t * 3 + j]; if (!map.has(v)) { map.set(v, o.pos.length / 3); o.pos.push(src.pos[v * 3], src.pos[v * 3 + 1], src.pos[v * 3 + 2]); o.nor.push(src.nor[v * 3], src.nor[v * 3 + 1], src.nor[v * 3 + 2]); o.uv.push(src.uv[v * 2], src.uv[v * 2 + 1]); } o.idx.push(map.get(v)); } } return o; };
const base = subset(H, true), rocketAll = subset(H, false);
// ---- the porthole GLASS as its own node (for the window peek): triangles of the rocket part whose texture colour is the glass blue
const texImg = await sharp(Buffer.from(mat0.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const blueAt = (u, v) => { const px = Math.min(texImg.info.width - 1, Math.max(0, Math.floor(u * texImg.info.width))), py = Math.min(texImg.info.height - 1, Math.max(0, Math.floor(v * texImg.info.height))); const o = (py * texImg.info.width + px) * 3; const r = texImg.data[o], b = texImg.data[o + 2]; return b - r > 40 && b > 135; };
const isGlass = (src, t) => { let n = 0, zc = 0, yc = 0; for (let j = 0; j < 3; j++) { const v = src.idx[t * 3 + j]; if (blueAt(src.uv[v * 2], src.uv[v * 2 + 1])) n++; zc += src.pos[v * 3 + 2]; yc += src.pos[v * 3 + 1]; } return n >= 2 && zc / 3 > 0.12 && yc / 3 > 0.35; };
const splitBy = (src, pred) => { const a = { pos: [], nor: [], uv: [], idx: [] }, b = { pos: [], nor: [], uv: [], idx: [] }; const ma = new Map(), mb = new Map(); for (let t = 0; t < src.idx.length / 3; t++) { const [o, m] = pred(t) ? [a, ma] : [b, mb]; for (let j = 0; j < 3; j++) { const v = src.idx[t * 3 + j]; if (!m.has(v)) { m.set(v, o.pos.length / 3); o.pos.push(src.pos[v * 3], src.pos[v * 3 + 1], src.pos[v * 3 + 2]); o.nor.push(src.nor[v * 3], src.nor[v * 3 + 1], src.nor[v * 3 + 2]); o.uv.push(src.uv[v * 2], src.uv[v * 2 + 1]); } o.idx.push(m.get(v)); } } return [a, b]; };
const [glass, rocket] = splitBy(rocketAll, (t) => isGlass(rocketAll, t));
let gc = [0, 0, 0], gr = 0; for (let i = 0; i < glass.pos.length; i += 3) { gc[0] += glass.pos[i]; gc[1] += glass.pos[i + 1]; gc[2] += glass.pos[i + 2]; } const gn = glass.pos.length / 3 || 1; gc = gc.map((v) => v / gn); for (let i = 0; i < glass.pos.length; i += 3) gr = Math.max(gr, Math.hypot(glass.pos[i + 1] - gc[1], glass.pos[i] - gc[0])); 
// ---- the door node: pivot on the hinge line (the edge of the leaf with the lowest raw z = the hinge side), leaf geometry relative to it; back skin + edge strips
const rawZ = (v) => door.P[v * 3 + 2];
let zH = Infinity; for (const v of loop) zH = Math.min(zH, rawZ(v));
let xs = 0, xn = 0; for (const v of loop) if (rawZ(v) < zH + 0.01) { xs += door.P[v * 3]; xn++; }
const pivot = T(xs / xn, 0 - 0.0 + minY, zH); // y irrelevant (vertical axis): at the ground
const dn = { pos: [], nor: [], uv: [], idx: [] };
const nv = D.pos.length / 3;
for (let v = 0; v < nv; v++) { dn.pos.push(D.pos[v * 3] - pivot[0], D.pos[v * 3 + 1] - pivot[1], D.pos[v * 3 + 2] - pivot[2]); dn.nor.push(D.nor[v * 3], D.nor[v * 3 + 1], D.nor[v * 3 + 2]); dn.uv.push(D.uv[v * 2], D.uv[v * 2 + 1]); }
dn.idx.push(...D.idx);
// the back skin: the same vertices pushed THICK * K "into" the hull (toward the model centre in x/z: -facing direction), flipped
const face = T(-1, 0, 0), o0 = T(0, 0, 0); const fx = face[0] - o0[0], fz = face[2] - o0[2]; // the door faces (fx, fz) = (0,-1) after the yaw
for (let v = 0; v < nv; v++) { dn.pos.push(D.pos[v * 3] - pivot[0] - fx * THICK * K, D.pos[v * 3 + 1] - pivot[1], D.pos[v * 3 + 2] - pivot[2] - fz * THICK * K); dn.nor.push(-D.nor[v * 3], -D.nor[v * 3 + 1], -D.nor[v * 3 + 2]); dn.uv.push(D.uv[v * 2], D.uv[v * 2 + 1]); }
for (let t = 0; t < D.idx.length; t += 3) dn.idx.push(nv + D.idx[t], nv + D.idx[t + 2], nv + D.idx[t + 1]);
// edge strips (flat shaded: own vertices)
const cenX = D.pos.filter((_, i) => i % 3 === 0).reduce((a, b) => a + b, 0) / nv, cenZ = D.pos.filter((_, i) => i % 3 === 2).reduce((a, b) => a + b, 0) / nv;
for (const [ca, cb] of bd) {
  const a = cn.rep[ca], b = cn.rep[cb];
  const pa = [D.pos[a * 3], D.pos[a * 3 + 1], D.pos[a * 3 + 2]], pb = [D.pos[b * 3], D.pos[b * 3 + 1], D.pos[b * 3 + 2]];
  const qa = [pa[0] - fx * THICK * K, pa[1], pa[2] - fz * THICK * K], qb = [pb[0] - fx * THICK * K, pb[1], pb[2] - fz * THICK * K];
  const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], e2 = [qa[0] - pa[0], qa[1] - pa[1], qa[2] - pa[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; let l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
  const mx = (pa[0] + pb[0]) / 2, mz = (pa[2] + pb[2]) / 2; if ((mx - cenX) * n[0] + (mz - cenZ) * n[2] < 0) n = n.map((q) => -q); // outward from the leaf's middle
  const ua = [D.uv[a * 2], D.uv[a * 2 + 1]], ub = [D.uv[b * 2], D.uv[b * 2 + 1]];
  const base0 = dn.pos.length / 3;
  for (const [p, u] of [[pa, ua], [pb, ub], [qb, ub], [qa, ua]]) { dn.pos.push(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]); dn.nor.push(...n); dn.uv.push(...u); }
  const flip = (() => { const t1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], t2 = [qb[0] - pa[0], qb[1] - pa[1], qb[2] - pa[2]]; const m = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]]; return m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0; })();
  if (flip) dn.idx.push(base0, base0 + 2, base0 + 1, base0, base0 + 3, base0 + 2); else dn.idx.push(base0, base0 + 1, base0 + 2, base0, base0 + 2, base0 + 3);
}
// ---- the recessed doorway behind the hole: the outline extruded back DEPTH (toward the centre), walls inward-facing, a back wall; dark lilac vertex colours, lighter near the door
const L = loop.map((v) => T(door.P[v * 3], door.P[v * 3 + 1], door.P[v * 3 + 2]));
let lcx = 0, lcy = 0, lcz = 0; for (const p of L) { lcx += p[0]; lcy += p[1]; lcz += p[2]; } lcx /= L.length; lcy /= L.length; lcz /= L.length;
const inter = { pos: [], nor: [], col: [], idx: [] };
const back = L.map((p) => [lcx + (p[0] - lcx) * 0.9 - fx * DEPTH * K, lcy + (p[1] - lcy) * 0.9, lcz + (p[2] - lcz) * 0.9 - fz * DEPTH * K]);
const C0 = [0.42, 0.37, 0.6], C1 = [0.09, 0.08, 0.17];
const addTri = (p, q, r, cp, cq, cr, towardPoint) => {
  const e1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], e2 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
  const mid = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3];
  const sgn = ((towardPoint[0] - mid[0]) * n[0] + (towardPoint[1] - mid[1]) * n[1] + (towardPoint[2] - mid[2]) * n[2]) >= 0 ? 1 : -1;
  const b0 = inter.pos.length / 3; const order = sgn > 0 ? [[p, cp], [q, cq], [r, cr]] : [[p, cp], [r, cr], [q, cq]];
  for (const [pt, col] of order) { inter.pos.push(pt[0] - pivot[0] * 0, pt[1], pt[2]); inter.nor.push(n[0] * sgn, n[1] * sgn, n[2] * sgn); inter.col.push(...col); }
  inter.idx.push(b0, b0 + 1, b0 + 2);
};
const viewPoint = [lcx - fx * DEPTH * K * 0.5, lcy, lcz - fz * DEPTH * K * 0.5]; // walls face the inside of the recess
for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length; addTri(L[i], L[j], back[j], C0, C0, C1, viewPoint); addTri(L[i], back[j], back[i], C0, C1, C1, viewPoint); }
const bc = back.reduce((a, p) => [a[0] + p[0] / back.length, a[1] + p[1] / back.length, a[2] + p[2] / back.length], [0, 0, 0]);
const outsidePt = [lcx + fx * 1, lcy, lcz + fz * 1]; // the back wall faces the door
for (let i = 0; i < back.length; i++) addTri(back[i], back[(i + 1) % back.length], bc, C1, C1, C1, outsidePt);
// ---- write
const outDoc = new Document(); const buf = outDoc.createBuffer();
const tex0 = mat0.getBaseColorTexture();
const jpg = await sharp(Buffer.from(tex0.getImage())).resize(TEX, TEX, { fit: 'inside' }).jpeg({ quality: 86 }).toBuffer();
const texture = outDoc.createTexture('rocketTex').setImage(new Uint8Array(jpg)).setMimeType('image/jpeg');
const material = outDoc.createMaterial('rocket').setBaseColorTexture(texture).setRoughnessFactor(1).setMetallicFactor(0).setEmissiveFactor([0, 0, 0]).setDoubleSided(false);
const matIn = outDoc.createMaterial('interior').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0).setEmissiveFactor([0, 0, 0]).setDoubleSided(true);
const mk = (name, d, m, col) => {
  const acc = (arr, type, Ctor) => outDoc.createAccessor().setBuffer(buf).setType(type).setArray(new Ctor(arr));
  const p = outDoc.createPrimitive().setMaterial(m).setAttribute('POSITION', acc(d.pos, 'VEC3', Float32Array)).setAttribute('NORMAL', acc(d.nor, 'VEC3', Float32Array)).setIndices(acc(d.idx, 'SCALAR', Uint16Array));
  if (d.uv) p.setAttribute('TEXCOORD_0', acc(d.uv, 'VEC2', Float32Array));
  if (col) p.setAttribute('COLOR_0', acc(col, 'VEC3', Float32Array));
  return outDoc.createNode(name).setMesh(outDoc.createMesh(name).addPrimitive(p));
};
const root = outDoc.createNode('moonRocketDoor');
const doorNode = mk('door', dn, material); doorNode.setTranslation(pivot);
root.addChild(mk('base', base, material)).addChild(mk('rocket', rocket, material)).addChild(mk('glass', glass, material)).addChild(doorNode).addChild(mk('interior', inter, matIn, inter.col));
const tris = (base.idx.length + rocket.idx.length + glass.idx.length + dn.idx.length + inter.idx.length) / 3;
let padR = 0; for (let i = 0; i < base.pos.length; i += 3) padR = Math.max(padR, Math.hypot(base.pos[i], base.pos[i + 2]));
let footY = Infinity; for (let i = 1; i < rocket.pos.length; i += 3) footY = Math.min(footY, rocket.pos[i]);
outDoc.createScene('moonRocketDoorScene').addChild(root).setExtras({ height: 1, padR: +padR.toFixed(4), footY: +footY.toFixed(4), padTop: PAD_TOP, tris, glass: { c: gc.map((v) => +v.toFixed(4)), r: +gr.toFixed(4), tris: glass.idx.length / 3 }, hinge: pivot.map((v) => +v.toFixed(4)), openAngle: -100, doorFacing: [fx, fz], doorW: +(2 * DHW * K).toFixed(4) });
await io.write(out, outDoc);
console.log(JSON.stringify({ out, trisBefore: before, tris, baseTris: base.idx.length / 3, rocketTris: rocket.idx.length / 3, glassTris: glass.idx.length / 3, glass: gc, glassR: gr, doorTris: dn.idx.length / 3, interiorTris: inter.idx.length / 3, doorRawTris: doorIdx.length / 3, loop: loop.length, hinge: pivot, facing: [fx, fz], padR, footY, bytes: statSync(out).size }));
