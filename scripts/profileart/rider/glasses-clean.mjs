// Clean the raw Tripo glasses GLB into the Bati-glasses asset (apps/web/public/lab/rider/bati-glasses.glb): ONE mesh / ONE material, pivot at the middle of the two lenses (the bridge), front (the lens side) facing +z with
// the temple arms running to -z, width (x extent) normalised to 1.0, texture downscaled to 512 (JPEG), unlit-friendly material (matte, no emissive, double sided).
//   node scripts/profileart/rider/glasses-clean.mjs <raw.glb> <out.glb>    env: M3D_TOOLS (@gltf-transform/core, sharp)
// The Tripo model comes out with z = the lens row (the longest axis = the frame width), x = the temple-arm axis (depth), y = up. Axes are remapped: new x = old z, new z = +-old x; the sign is detected (the lens end of the arm axis has the larger spread in the row / up directions).
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`);
const { NodeIO } = req('@gltf-transform/core'); const sharp = req('sharp');
const [src, dst] = process.argv.slice(2);
const io = new NodeIO(); const doc = await io.read(src); const root = doc.getRoot(); const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
if (prims.length !== 1) throw new Error(`expected 1 primitive, got ${prims.length}`);
const p = prims[0]; const pos = p.getAttribute('POSITION'); const nrm = p.getAttribute('NORMAL'); const n = pos.getCount(); const v = [0, 0, 0];
// remap first: (x, y, z) <- (z_old, y_old, s * x_old); s is decided below
const raw = []; for (let i = 0; i < n; i++) { pos.getElement(i, v); raw.push([v[0], v[1], v[2]]); }
const sp = (sign) => { let t = 0; for (const q of raw) if (q[0] * sign > 0) t += Math.abs(q[2]) + Math.abs(q[1]); return t; };
const s = sp(1) >= sp(-1) ? 1 : -1; console.log('lens end is', s > 0 ? '+x' : '-x', 'of the raw model', { plus: +sp(1).toFixed(1), minus: +sp(-1).toFixed(1) });
const P = raw.map((q) => [q[2], q[1], q[0] * s]); const bb = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; for (const q of P) for (let k = 0; k < 3; k++) { bb.min[k] = Math.min(bb.min[k], q[k]); bb.max[k] = Math.max(bb.max[k], q[k]); }
const ext = bb.max.map((m, k) => m - bb.min[k]); console.log('vertices', n, 'triangles', p.getIndices().getCount() / 3, 'extent (x width, y, z depth)', ext.map((x) => +x.toFixed(4)));
// the lens plane = the median z of the vertices in the front 35 % of the depth, centre x / y = the bbox centre (the bridge sits between the lenses)
const zr = P.map((q) => q[2]).sort((a, b) => a - b); const zl = zr[Math.floor(zr.length * 0.85)]; const cx = (bb.min[0] + bb.max[0]) / 2, cy = (bb.min[1] + bb.max[1]) / 2; const k = 1 / ext[0];
console.log('front plane z', +zl.toFixed(4));
for (let i = 0; i < n; i++) { const q = P[i]; pos.setElement(i, [(q[0] - cx) * k, (q[1] - cy) * k, (q[2] - zl) * k]); }
if (nrm) { for (let i = 0; i < n; i++) { nrm.getElement(i, v); nrm.setElement(i, [v[2], v[1], v[0] * s]); } }
// the remap (x, y, z) <- (z, y, s x) is a reflection when s = +1 (determinant -1): fix the winding
{ const idx = p.getIndices(); const a = idx.getArray(); for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } idx.setArray(a); console.log('winding flipped (axis remap is a reflection)'); }
for (const nd of root.listNodes()) { nd.setTranslation([0, 0, 0]); nd.setRotation([0, 0, 0, 1]); nd.setScale([1, 1, 1]); }
// mirror error: for a sample of vertices, the distance to the nearest vertex of the x-mirrored set (frame width = 1)
const pts = []; for (let i = 0; i < n; i++) { pos.getElement(i, v); pts.push([v[0], v[1], v[2]]); } let asym = 0, sum = 0, cnt = 0; for (let i = 0; i < n; i += 6) { const q = pts[i]; let best = 1e9; for (const r of pts) { const d = Math.hypot(q[0] + r[0], q[1] - r[1], q[2] - r[2]); if (d < best) best = d; } asym = Math.max(asym, best); sum += best; cnt++; }
console.log('mirror error (frame width = 1): mean', (sum / cnt).toFixed(4), 'max', asym.toFixed(4));
// material: matte, no emissive / metal, double sided; texture 2048 -> 512 JPEG
const mat = p.getMaterial(); mat.setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(true).setEmissiveFactor([0, 0, 0]);
const tex = mat.getBaseColorTexture(); const img = tex.getImage(); const small = await sharp(Buffer.from(img)).resize(512, 512, { fit: 'fill' }).jpeg({ quality: 88 }).toBuffer(); tex.setImage(new Uint8Array(small)).setMimeType('image/jpeg'); console.log('texture', small.length, 'bytes');
await io.write(dst, doc); console.log('wrote', dst);
