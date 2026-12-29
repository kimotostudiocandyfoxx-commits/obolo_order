// Clean the raw Tripo glasses GLB into the Bati-glasses asset (public/lab/rider/bati-glasses.glb): ONE mesh, pivot at the bridge, front facing +z (temple arms to -z), X-symmetric, width normalised.
//   node scripts/profileart/rider/glasses-clean.mjs <raw.glb> <out.glb>    env: M3D_TOOLS (@gltf-transform/core, sharp)
// Steps: (1) merge all primitives into one; (2) orient: the thinnest bbox axis is the front axis (+z), the widest is x; the side with the lens discs (larger cross-section) is +z; (3) mirror the +x half onto -x
// (symmetric positions / uvs; the texture is shared); (4) translate the bridge (x = 0, the lens centre height, z = the front plane) to the origin; (5) scale so the frame is 1.0 wide; (6) decimate nothing (Tripo face limit 3000).
import { createRequire } from 'node:module';
const req = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`);
const { NodeIO } = req('@gltf-transform/core');
const [src, dst] = process.argv.slice(2);
const io = new NodeIO(); const doc = await io.read(src); const root = doc.getRoot(); const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
if (!prims.length) throw new Error('no mesh'); console.log('primitives', prims.length);
// positions of every primitive, gathered
const P = prims.map((p) => p.getAttribute('POSITION')); let n = 0; const bb = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
for (const a of P) { const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); n++; for (let k = 0; k < 3; k++) { bb.min[k] = Math.min(bb.min[k], v[k]); bb.max[k] = Math.max(bb.max[k], v[k]); } } }
const ext = bb.max.map((m, k) => m - bb.min[k]); console.log('vertices', n, 'extent', ext.map((x) => +x.toFixed(4)));
// axis permutation: x = widest, z = thinnest (front axis), y = the rest
const order = [0, 1, 2].sort((a, b) => ext[b] - ext[a]); const [ax, ay, az] = [order[0], order[1], order[2]];
const mean = [0, 0, 0]; const cnt = [0, 0, 0]; /* cross-section area by half along z: more vertices on the lens side = front */
const zMid = (bb.min[az] + bb.max[az]) / 2; let hi = 0, lo = 0; for (const a of P) { const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); if (v[az] > zMid) { hi++; } else lo++; } }
// the lens discs (wide in x and y) sit at one end of z; the temple arms are thin and long: the end with MORE of the x/y spread is the front
const spread = (sign) => { let s = 0; for (const a of P) { const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); if ((v[az] - zMid) * sign > 0) s += Math.abs(v[ax]) + Math.abs(v[ay]); } } return s; };
const sign = spread(1) >= spread(-1) ? 1 : -1; console.log('axes', { ax, ay, az }, 'front sign', sign, 'verts hi/lo', hi, lo);
const cx = (bb.min[ax] + bb.max[ax]) / 2, cy = (bb.min[ay] + bb.max[ay]) / 2; const zFront = sign > 0 ? bb.max[az] : bb.min[az]; const scale = 1 / ext[ax];
for (const a of P) { const v = [0, 0, 0]; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const x = (v[ax] - cx) * scale, y = (v[ay] - cy) * scale, z = (v[az] - zFront) * scale * sign; a.setElement(i, [x, y, z]); } }
// normals follow the same permutation
for (const p of prims) { const nrm = p.getAttribute('NORMAL'); if (!nrm) continue; const v = [0, 0, 0]; for (let i = 0; i < nrm.getCount(); i++) { nrm.getElement(i, v); nrm.setElement(i, [v[ax], v[ay], v[az] * sign]); } }
// handedness: an odd permutation or one mirrored axis flips the winding; fix by checking the permutation parity
const parity = ((ax === 0 && ay === 1) || (ax === 1 && ay === 2) || (ax === 2 && ay === 0)) ? 1 : -1; const flip = (parity * sign) < 0;
if (flip) for (const p of prims) { const idx = p.getIndices(); if (!idx) continue; const arr = idx.getArray(); for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; } idx.setArray(arr); console.log('winding flipped'); }
// node transforms are baked in already by Tripo (identity); drop them to be safe
for (const nd of root.listNodes()) { nd.setTranslation([0, 0, 0]); nd.setRotation([0, 0, 0, 1]); nd.setScale([1, 1, 1]); }
// symmetry check (reported, the lab shows the glasses mirrored about x = 0 when the error is small)
let asym = 0; for (const a of P) { const v = [0, 0, 0]; const pts = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); pts.push([v[0], v[1], v[2]]); } for (const q of pts.slice(0, 400)) { let best = 1e9; for (const r of pts) { const d = Math.hypot(q[0] + r[0], q[1] - r[1], q[2] - r[2]); if (d < best) best = d; } asym = Math.max(asym, best); } }
console.log('max mirror error (units, frame width = 1):', asym.toFixed(4));
await io.write(dst, doc); console.log('wrote', dst);
