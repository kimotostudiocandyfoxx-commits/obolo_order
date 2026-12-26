// Stray-paw fix (sheep): the Tripo mesh has a third, dangling paw (dark hoof + wool) in the mouth of one sleeve, next to the clasped hands (PROFILE-3D.md section 7c).
//   node scripts/profileart/a3d-fixpaw.mjs <in.glb> <out.glb> x0,x1,y0,y1,z0,z1 [shrink 0.7]      env: M3D_TOOLS (sharp, gltf-transform)
// Triangles inside the box whose albedo texel is hoof-dark or wool-cream are grouped into connected pieces; the pieces holding >= 8 hoof triangles are the paw. The hoof triangles get their own
// vertices with UV = the nearest clean wool vertex (wool pool = non-hoof vertices of all selected pieces) and every hoof vertex (also in place, so the neighbouring triangles follow) is pulled `shrink`
// of the way to the wool centre: the paw becomes a small wool puff at the sleeve mouth. A cut would open a hole in the sleeve wall (the mesh has no inside). Deterministic; +about 50 vertices, same triangles.
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions'); const sharp = req('sharp');
const [inP, outP, boxS, shrinkS = '0.7'] = process.argv.slice(2); const bx = boxS.split(',').map(Number), SH = +shrinkS;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(inP);
const tex = doc.getRoot().listTextures()[0]; const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const TW = info.width, TH = info.height;
const p0 = doc.getRoot().listMeshes()[0].listPrimitives()[0]; const Pa = p0.getAttribute('POSITION'), UVa = p0.getAttribute('TEXCOORD_0'); const P = Pa.getArray(), UV = UVa.getArray(), IDX = p0.getIndices().getArray();
const T = [];
for (let t = 0; t < IDX.length / 3; t++) { const c = [0, 0, 0]; let u = 0, v = 0; for (let k = 0; k < 3; k++) { const i = IDX[t * 3 + k]; for (let a = 0; a < 3; a++) c[a] += P[i * 3 + a] / 3; u += UV[i * 2] / 3; v += UV[i * 2 + 1] / 3; }
  const o = (Math.min(TH - 1, Math.floor(v * TH)) * TW + Math.min(TW - 1, Math.floor(u * TW))) * 3; const dark = data[o] < 130 && data[o + 1] < 100, cream = data[o + 2] >= 165;
  const inb = c[0] > bx[0] && c[0] < bx[1] && c[1] > bx[2] && c[1] < bx[3] && c[2] > bx[4] && c[2] < bx[5]; T.push({ t, dark, sel: inb && (dark || cream) }); }
const sel = T.filter((x) => x.sel); const byV = new Map(); for (const x of sel) for (let k = 0; k < 3; k++) { const i = IDX[x.t * 3 + k]; (byV.get(i) ?? byV.set(i, []).get(i)).push(x); }
const seen = new Set(), comps = []; for (const x of sel) { if (seen.has(x.t)) continue; const st = [x], mem = []; seen.add(x.t); while (st.length) { const y = st.pop(); mem.push(y); for (let k = 0; k < 3; k++) for (const z of byV.get(IDX[y.t * 3 + k])) if (!seen.has(z.t)) { seen.add(z.t); st.push(z); } } comps.push(mem); }
const paw = comps.filter((m) => m.filter((q) => q.dark).length >= 8); console.log('pieces', comps.length, 'paw pieces (triangles/hoof)', paw.map((m) => `${m.length}/${m.filter((q) => q.dark).length}`).join(' ')); if (!paw.length) throw new Error('paw not found in the box');
const dkT = []; const dkV = new Set(); for (const m of paw) for (const q of m) if (q.dark) { dkT.push(q.t); for (let k = 0; k < 3; k++) dkV.add(IDX[q.t * 3 + k]); }
const woolV = new Set(); for (const m of comps) for (const q of m) if (!q.dark) for (let k = 0; k < 3; k++) if (!dkV.has(IDX[q.t * 3 + k])) woolV.add(IDX[q.t * 3 + k]);
const wl = [...woolV]; if (wl.length < 6) throw new Error('no wool vertices'); const WC = [0, 1, 2].map((a) => wl.reduce((s, v) => s + P[v * 3 + a], 0) / wl.length);
const nV0 = Pa.getCount(); const map = new Map(), extra = [], NEWUV = []; const idx = Uint32Array.from(IDX);
for (const t of dkT) for (let k = 0; k < 3; k++) { const i = IDX[t * 3 + k]; if (!map.has(i)) { map.set(i, nV0 + extra.length); extra.push(i); let best = wl[0], bd = 1e9; for (const w of wl) { const d = Math.hypot(P[i * 3] - P[w * 3], P[i * 3 + 1] - P[w * 3 + 1], P[i * 3 + 2] - P[w * 3 + 2]); if (d < bd) { bd = d; best = w; } } NEWUV.push([UV[best * 2], UV[best * 2 + 1]]); } idx[t * 3 + k] = map.get(i); }
const pull = (arr, i) => { for (let a = 0; a < 3; a++) arr[i * 3 + a] += (WC[a] - arr[i * 3 + a]) * SH; };
for (const s of p0.listSemantics()) { const a = p0.getAttribute(s), n = a.getElementSize(), old = a.getArray(), arr = new old.constructor((nV0 + extra.length) * n); arr.set(old);
  extra.forEach((src, j) => { for (let c = 0; c < n; c++) arr[(nV0 + j) * n + c] = old[src * n + c]; if (s === 'TEXCOORD_0') { arr[(nV0 + j) * 2] = NEWUV[j][0]; arr[(nV0 + j) * 2 + 1] = NEWUV[j][1]; } });
  if (s === 'POSITION') { for (const i of dkV) pull(arr, i); for (let j = 0; j < extra.length; j++) pull(arr, nV0 + j); } a.setArray(arr); }
p0.getIndices().setArray(nV0 + extra.length < 65536 ? new Uint16Array(idx) : idx); await io.write(outP, doc); console.log('paw fix: vertices', nV0, '->', nV0 + extra.length);
