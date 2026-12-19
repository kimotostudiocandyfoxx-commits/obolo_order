// Mesh QA gates for a member's Tripo head (design/spec/planet-mini-3d.md section 7). node qa_head.mjs head.glb [...]
// Prints one JSON line per head with the measures and PASS/FAIL per gate:
//  tris (<= 12k raw / <= 4.5k game), holes (open boundary edges / all edges after welding <= 1.5%), parts (largest
//  connected piece >= 97% of triangles: no floating specks), neck (narrowest slice in the lower 40% narrower than 0.62 of
//  the skull: a clean neck to sit in the collar), aspect (height / width 0.8-1.7: not a bust, not a flat card),
//  skin (a skin-coloured face patch exists at the front), garment (no large non-skin, non-hair band below the neck).
import { createRequire } from 'node:module';
const require = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { MeshoptDecoder } = require('meshoptimizer');
const sharp = require('sharp');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
// skin is judged against the member's OWN face colour (sampled at the front of the face), never a fixed light tone:
// a fixed rule (r > 150 ...) failed dark skin (s06) - a fairness bug found in round h6
let REF = [200, 150, 120];
let HAIR = null;
const isHair = ([r, g, b]) => !!HAIR && Math.hypot(r - HAIR[0], g - HAIR[1], b - HAIR[2]) < 60;
const isSkin = ([r, g, b]) => Math.hypot(r - REF[0], g - REF[1], b - REF[2]) < 48 && r >= g && g >= b - 10;
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const P = [], T = [], C = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices();
      const tex = prim.getMaterial()?.getBaseColorTexture(); let img = null, W = 0, H = 0;
      if (tex) { const r = await sharp(Buffer.from(tex.getImage())).raw().ensureAlpha().toBuffer({ resolveWithObject: true }); img = r.data; W = r.info.width; H = r.info.height; }
      const base = P.length;
      for (let i = 0; i < pos.getCount(); i++) { const p = pos.getElement(i, []); P.push([M[0]*p[0]+M[4]*p[1]+M[8]*p[2]+M[12], M[1]*p[0]+M[5]*p[1]+M[9]*p[2]+M[13], M[2]*p[0]+M[6]*p[1]+M[10]*p[2]+M[14]]);
        const q = uv.getElement(i, []); const x = Math.min(W - 1, Math.max(0, Math.floor(q[0] * W))), y = Math.min(H - 1, Math.max(0, Math.floor(q[1] * H))); const k = (y * W + x) * 4; C.push(img ? [img[k], img[k + 1], img[k + 2]] : [128, 128, 128]); }
      for (let t = 0; t < idx.getCount(); t += 3) T.push([base + idx.getScalar(t), base + idx.getScalar(t + 1), base + idx.getScalar(t + 2)]);
    }
  }
  {
    // reference skin: the front-most vertices around the middle of the face height (nose/cheeks), median colour
    let mnx = 9, mxx = -9, mny = 9, mxy = -9; for (const p of P) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
    const cand = []; P.forEach((p, i) => { const h = (p[1] - mny) / (mxy - mny); if (h > 0.3 && h < 0.55 && p[0] > mxx - 0.12 * (mxx - mnx)) cand.push(C[i]); });
    if (cand.length) { const med = (k) => cand.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(cand.length / 2)]; REF = [med(0), med(1), med(2)]; }
  }
  // the member's hair colour (top of the head, median): hair hanging below the chin is not a garment (e2e 2026-12-19: lavender
  // hair was flagged); paper-white texels on the neck stump are the views' white background baked by Tripo (dark-skin e02 was
  // flagged by them), never a garment either
  {
    let mny = 9, mxy = -9; for (const p of P) { mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
    const top = []; P.forEach((p, i) => { if ((p[1] - mny) / (mxy - mny) > 0.92) top.push(C[i]); });
    if (top.length) { const med = (k) => top.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(top.length / 2)]; HAIR = [med(0), med(1), med(2)]; }
  }
  // weld by position (UV seams split vertices)
  const key = (p) => p.map((v) => Math.round(v * 2e4)).join(',');
  const id = new Map(); const wv = P.map((p) => { const k = key(p); if (!id.has(k)) id.set(k, id.size); return id.get(k); });
  const edges = new Map();
  for (const t of T) for (let e = 0; e < 3; e++) { const a = wv[t[e]], b = wv[t[(e + 1) % 3]]; const k = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(k, (edges.get(k) || 0) + 1); }
  let open = 0; for (const n of edges.values()) if (n === 1) open++;
  // components (union-find over welded verts)
  const par = Array.from({ length: id.size }, (_, i) => i); const fd = (x) => (par[x] === x ? x : (par[x] = fd(par[x])));
  for (const t of T) { par[fd(wv[t[1]])] = fd(wv[t[0]]); par[fd(wv[t[2]])] = fd(wv[t[0]]); }
  const cnt = new Map(); for (const t of T) { const r = fd(wv[t[0]]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  const largest = Math.max(...cnt.values()) / T.length;
  // bbox; Tripo front = +x -> width along z
  let mn = [9, 9, 9], mx = [-9, -9, -9]; for (const p of P) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
  const Hh = mx[1] - mn[1], Wd = mx[2] - mn[2];
  const N = 40, ext = Array.from({ length: N }, () => [9, -9]);
  for (const p of P) { const s = Math.min(N - 1, Math.floor(((p[1] - mn[1]) / Hh) * N)); ext[s][0] = Math.min(ext[s][0], p[2]); ext[s][1] = Math.max(ext[s][1], p[2]); }
  let skull = 0; for (let s = Math.floor(N * 0.45); s < N; s++) skull = Math.max(skull, ext[s][1] - ext[s][0]);
  // the neck = the narrowest SKIN slice below the widest skin slice (cheeks) in the lower half: long hair around it does not count
  const sk = Array.from({ length: N }, () => [9, -9]);
  P.forEach((p, i) => { if (!isSkin(C[i])) return; const s = Math.min(N - 1, Math.floor(((p[1] - mn[1]) / Hh) * N)); sk[s][0] = Math.min(sk[s][0], p[2]); sk[s][1] = Math.max(sk[s][1], p[2]); });
  let cheekS = 0, cheek = 0; for (let s = 0; s < Math.floor(N * 0.7); s++) { const w = sk[s][1] - sk[s][0]; if (w > cheek) { cheek = w; cheekS = s; } }
  let neck = 9, neckS = 0; for (let s = 0; s < cheekS; s++) { const w = sk[s][1] - sk[s][0]; if (w > 0 && w < neck) { neck = w; neckS = s; } }
  // skin at the front middle; garment band under the neck
  let skinFront = 0, front = 0, garment = 0, under = 0;
  const neckY = mn[1] + ((neckS + 0.5) / N) * Hh;
  P.forEach((p, i) => { const h = (p[1] - mn[1]) / Hh; if (h > 0.35 && h < 0.65 && p[0] > (mn[0] + mx[0]) / 2) { front++; if (isSkin(C[i])) skinFront++; }
    if (p[1] < neckY && p[0] > (mn[0] + mx[0]) / 2 && Math.abs(p[2] - (mn[2] + mx[2]) / 2) < 0.3 * Wd) { under++; const [r, g, b] = C[i]; if (!isSkin(C[i]) && !isHair(C[i]) && !(r > 248 && g > 248 && b > 248) && !(r < 90 && g < 90 && b < 90) && Math.abs(r - g) < 25 && Math.abs(g - b) < 25 && r > 150) garment++; } });
  const m = { neckY: +((neckS + 0.5) / N).toFixed(3), tris: T.length, holes: +(open / edges.size).toFixed(4), parts: +largest.toFixed(3), neck: +(neck / skull).toFixed(2), aspect: +(Hh / Wd).toFixed(2), skin: +(skinFront / Math.max(1, front)).toFixed(2), garment: +(garment / Math.max(1, under)).toFixed(2) };
  const g = { tris: m.tris <= Number(process.env.QA_MAX_TRIS || 20500), // the R master is 20k since 2026-12-19 (user-head-pipeline.md)
    holes: m.holes <= 0.015, parts: m.parts >= 0.97, neck: m.neck <= 0.62, aspect: m.aspect >= 0.8 && m.aspect <= 1.7, skin: m.skin >= 0.04, garment: m.garment <= 0.25 };
  console.log(JSON.stringify({ file: f.split('/').pop(), ref: REF, ...m, pass: Object.values(g).every(Boolean), fail: Object.keys(g).filter((k) => !g[k]) }));
}
