// MONBAN glb tier for the Temple hall: raw Tripo multiview glb -> feet on y=0, facing +z, height H world units, 1024 webp texture, meshopt.
//   node scripts/monban/derive-monban.mjs <raw.glb> <out.glb>   env: LIBS (a folder with node_modules/{@gltf-transform/*,meshoptimizer,sharp}), H (default 1.3), TEX (default 1024), SIMPLIFY (target tris, optional)
// The raw Tripo model is centred on the origin (unit-height box), faces +x. Vertices are rotated/scaled/translated here (baked, no node transform) so the runtime needs no fix-ups.
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.LIBS || '/tmp/claude-0/m3d-tools'}/`);
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const fn = req('@gltf-transform/functions');
const mo = req('meshoptimizer');
const sharp = req('sharp');
await Promise.all([mo.MeshoptEncoder.ready, mo.MeshoptDecoder.ready, mo.MeshoptSimplifier.ready]);
const [IN, OUT] = process.argv.slice(2);
const H = Number(process.env.H || 1.3), TEX = Number(process.env.TEX || 1024);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': mo.MeshoptDecoder, 'meshopt.encoder': mo.MeshoptEncoder });
const doc = await io.read(IN);
await doc.transform(fn.flatten());
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
// bounds of the raw model
let minY = Infinity, maxY = -Infinity;
for (const p of prims) { const a = p.getAttribute('POSITION'); const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]); } }
const S = H / (maxY - minY);
// BACK_C (0..0.5, default 0): compress the depth BEHIND the body axis (raw x < 0, the raw model faces +x) by up to BACK_C, weighted by height: none at the hem (keeps the bell),
// full over the skirt/torso where the back bulges, easing off over the hood so its back stays round, none at the hood tip. The front (x >= 0) is untouched; x' = x * (1 - BACK_C * w(h)) is
// continuous at x = 0, so nothing tears and the UVs only stretch by the same factor. Done on the raw vertices BEFORE the hull is built, so the outline hull follows.
const BACK_C = Number(process.env.BACK_C ?? 0); // 0 = as modelled; 0.25 = the v25 fallback (back depth compressed)
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wBack = (h) => sm(0.06, 0.3, h) * (1 - 0.55 * sm(0.62, 0.8, h)) * (1 - sm(0.8, 0.98, h)) ;
if (BACK_C > 0) for (const p of prims) {
  const a = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL'), v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v); if (v[0] >= 0) continue;
    const k = 1 - BACK_C * wBack((v[1] - minY) / (maxY - minY));
    a.setElement(i, [v[0] * k, v[1], v[2]]);
    if (n) { const m = [0, 0, 0]; n.getElement(i, m); const l = Math.hypot(m[0] / k, m[1], m[2]) || 1; n.setElement(i, [m[0] / k / l, m[1] / l, m[2] / l]); }
  }
}
const th = -Math.PI / 2, c = Math.cos(th), s = Math.sin(th); // +x (Tripo's front) -> +z
for (const p of prims) {
  const a = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL'), v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, [(v[0] * c + v[2] * s) * S, (v[1] - minY) * S, (-v[0] * s + v[2] * c) * S]); }
  if (n) for (let i = 0; i < n.getCount(); i++) { n.getElement(i, v); n.setElement(i, [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]); }
}
// centre x/z on the bounding box centre (the hem flare is roughly symmetric)
{ let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const v = [0, 0, 0];
  for (const p of prims) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]); } }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const p of prims) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, [v[0] - cx, v[1], v[2] - cz]); } } }
for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(0).setRoughnessFactor(1); }
// the brown outline hull: a welded, position-only, simplified copy (default ~OUTLINE_TRIS triangles) as a second mesh node called "outline" (the runtime inflates it along its normals; the body mesh keeps its UVs)
{
  const OT = Number(process.env.OUTLINE_TRIS || 4000);
  const prim = prims[0], pa = prim.getAttribute('POSITION'), ia = prim.getIndices().getArray();
  const key = new Map(), remap = new Uint32Array(pa.getCount()), pos = [], v = [0, 0, 0];
  for (let i = 0; i < pa.getCount(); i++) { pa.getElement(i, v); const k = v.map((x) => Math.round(x * 1e5)).join(','); let j = key.get(k); if (j === undefined) { j = pos.length / 3; key.set(k, j); pos.push(...v); } remap[i] = j; }
  const idx = Uint32Array.from(ia, (i) => remap[i]);
  const [simp, err] = mo.MeshoptSimplifier.simplify(idx, new Float32Array(pos), 3, OT * 3, 0.004, ['ErrorAbsolute']);
  // HULL_CLIP (default on): drop hull triangles inside the hood opening (front of the head, y 0.9-1.22, |x| < 0.15): there the inflated hull lies in front of the concave dark interior and drew a brown line under the eye
  const keepTri = (a, b, c) => { if (process.env.HULL_CLIP === '0') return true; const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3; const k = H / 1.3; return !(cy > 0.9 * k && cy < 1.22 * k && Math.abs(cx) < 0.15 * k && cz > 0.06 * k); };
  const simp2 = []; for (let i = 0; i < simp.length; i += 3) if (keepTri(simp[i], simp[i + 1], simp[i + 2])) simp2.push(simp[i], simp[i + 1], simp[i + 2]);
  const used = new Map(), np = []; const ni = Uint32Array.from(simp2, (i) => { let j = used.get(i); if (j === undefined) { j = np.length / 3; used.set(i, j); np.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } return j; });
  const buf = doc.getRoot().listBuffers()[0];
  const op = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(np)).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(ni).setBuffer(buf)).setMaterial(prim.getMaterial());
  const om = doc.createMesh('outline').addPrimitive(op);
  doc.getRoot().getDefaultScene().addChild(doc.createNode('outline').setMesh(om));
  console.log('outline hull', ni.length / 3, 'tris, error', err.toFixed(5));
}
// TEXFIX (default on): harmonise the Tripo texture to the concept palette. Everything in the purple/pink/blue band (hue 235-360 deg, value > 0.5, so the dark plum hood interior and the blue planet are
// outside) is pulled to the concept lavender hue (268 deg, keeping a little of its own variation), its saturation is clamped to a pastel range and lighter-than-lavender mid values are lifted a little: this
// removes the dusty-rose smears (stretched outline strokes on seams no input view saw straight on), the blue stripes and the pink blotches on the hood side. Gold, cream, brown, plum stay untouched.
if (process.env.TEXFIX !== '0') {
  for (const t of doc.getRoot().listTextures()) {
    const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let n = 0;
    for (let i = 0; i < data.length; i += 3) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d < 0.001 || mx < 0.5) continue; // (value below 0.5 = plum interior, brown outlines: untouched)
      let sat = d / mx; let h;
      if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60;
      if ((h >= 60 && h < 160 && sat > 0.06) || (h < 26 && sat > 0.16 && sat < 0.45 && mx > 0.62)) { // peach / tan fill patches and pale green fringes (areas no input view saw straight on): cream, like the trim around them
        const cr = 0.96, cg = 0.91, cb = 0.8; data[i] = Math.round((cr + (mx - 0.9) * 0.3) * 255); data[i + 1] = Math.round(cg * 255); data[i + 2] = Math.round(cb * 255); n++; continue;
      }
      if (h < 235 || h > 360 || sat < 0.06) continue;
      const hn = 268 + Math.max(-40, Math.min(60, h - 268)) * 0.12;
      sat = Math.min(0.32, Math.max(0.12, sat * 0.9));
      let v = mx; if (v > 0.65 && v < 0.88) v += (0.88 - v) * 0.45;
      const hh = hn / 60, c = v * sat, x = c * (1 - Math.abs((hh % 2) - 1)), m = v - c; // sextant 4..5 (hue 240-360)
      const [rr, gg, bb] = hh < 5 ? [x, 0, c] : [c, 0, x];
      data[i] = Math.round((rr + m) * 255); data[i + 1] = Math.round((gg + m) * 255); data[i + 2] = Math.round((bb + m) * 255); n++;
    }
    t.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer()).setMimeType('image/jpeg');
    console.log('texfix recoloured', n, 'of', info.width * info.height, 'pixels');
  }
}
const steps = [fn.dedup(), fn.prune(), fn.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TEX, TEX], quality: 90 })];
if (process.env.SIMPLIFY) steps.push(fn.simplify({ simplifier: mo.MeshoptSimplifier, ratio: 0, error: 0.001, lockBorder: false }));
steps.push(fn.meshopt({ encoder: mo.MeshoptEncoder, level: 'medium' }));
await doc.transform(...steps);
doc.getRoot().getDefaultScene() ?? 0;
await io.write(OUT, doc);
const prims2 = doc.getRoot().listMeshes().filter((m) => m.getName() !== 'outline').flatMap((m) => m.listPrimitives());
let tris = 0, minB = [1e9, 1e9, 1e9], maxB = [-1e9, -1e9, -1e9];
for (const p of prims2) { tris += p.getIndices().getCount() / 3; const a = p.getAttribute('POSITION'); minB = a.getMin(minB).slice(); maxB = a.getMax(maxB).slice(); }
console.log(JSON.stringify({ tris, min: minB.map((x) => +x.toFixed(3)), max: maxB.map((x) => +x.toFixed(3)), H, TEX }));
