// Minimal GLB reader / writer for the animal models (one mesh, one material, one embedded image). No dependencies, deterministic output.
import { readFileSync, writeFileSync } from 'node:fs';

const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function readGlb(file) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb');
  const jl = b.readUInt32LE(12); const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bo = 20 + jl; const bl = b.readUInt32LE(bo); const bin = b.subarray(bo + 8, bo + 8 + bl);
  const acc = (i) => { // typed array copy of accessor i (de-interleaved)
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type];
    const stride = v.byteStride ?? n * T.BYTES_PER_ELEMENT; const out = new T(a.count * n); const base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const dv = new DataView(bin.buffer, bin.byteOffset); const get = { 5126: 'getFloat32', 5123: 'getUint16', 5125: 'getUint32', 5121: 'getUint8', 5122: 'getInt16', 5120: 'getInt8' }[a.componentType]; const bs = T.BYTES_PER_ELEMENT;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](base + k * stride + c * bs, true);
    if (a.normalized) { const f = new Float32Array(out.length); for (let i = 0; i < out.length; i++) f[i] = out[i] / (T === Uint8Array ? 255 : 65535); return f; }
    return out;
  };
  const prim = json.meshes[0].primitives[0];
  const img = json.images[0]; const iv = json.bufferViews[img.bufferView];
  return { json, bin, acc, position: acc(prim.attributes.POSITION), normal: acc(prim.attributes.NORMAL), uv: acc(prim.attributes.TEXCOORD_0), index: acc(prim.indices), image: Buffer.from(bin.subarray(iv.byteOffset ?? 0, (iv.byteOffset ?? 0) + iv.byteLength)), imageMime: img.mimeType, material: json.materials[0] };
}

/** write a skinned (or plain) GLB.  skin = { bones:[{name,parent,t:[x,y,z]}] (rest translations local to parent, identity rotation), joints:Uint8Array(4n), weights:Float32Array(4n) }  */
export function writeGlb(file, m, skin) {
  const chunks = []; const views = []; const accessors = []; let off = 0;
  const push = (arr, target, extra = {}) => { const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (buf.length % 4)) % 4; const view = { buffer: 0, byteOffset: off, byteLength: buf.length }; if (target) view.target = target; chunks.push(buf, Buffer.alloc(pad)); off += buf.length + pad; views.push(view); return views.length - 1; };
  const addAcc = (arr, type, ct, target, minmax, normalized) => { const bv = push(arr, target); const a = { bufferView: bv, componentType: ct, count: arr.length / NC[type], type }; if (normalized) a.normalized = true; if (minmax) { a.min = minmax[0]; a.max = minmax[1]; } accessors.push(a); return accessors.length - 1; };
  const n = m.position.length / 3; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], m.position[i * 3 + c]); mx[c] = Math.max(mx[c], m.position[i * 3 + c]); }
  const attributes = { POSITION: addAcc(m.position, 'VEC3', 5126, 34962, [mn, mx]), NORMAL: addAcc(m.normal, 'VEC3', 5126, 34962), TEXCOORD_0: addAcc(m.uv, 'VEC2', 5126, 34962) };
  const quantise = (w) => { const out = new Uint8Array(w.length); for (let i = 0; i < w.length; i += 4) { let sum = 0, big = 0; for (let k = 0; k < 4; k++) { out[i + k] = Math.round(w[i + k] * 255); sum += out[i + k]; if (w[i + k] > w[i + big]) big = k; } out[i + big] += 255 - sum; } return addAcc(out, 'VEC4', 5121, 34962, null, true); };
  if (skin) { attributes.JOINTS_0 = addAcc(skin.joints, 'VEC4', 5121, 34962); attributes.WEIGHTS_0 = quantise(skin.weights); }
  const indices = addAcc(m.index, 'SCALAR', m.index.length && m.index instanceof Uint32Array ? 5125 : 5123, 34963);
  const imgView = push(new Uint8Array(m.image), 0);
  const json = { asset: { generator: 'obolo-rig 1', version: '2.0' }, accessors, bufferViews: views, samplers: [{ wrapS: 10497, wrapT: 10497 }], textures: [{ source: 0, sampler: 0 }], images: [{ name: 'albedo', mimeType: m.imageMime, bufferView: imgView }], buffers: [{ byteLength: 0 }], materials: [m.material], meshes: [{ name: 'animal', primitives: [{ attributes, mode: 4, material: 0, indices }] }], scenes: [{ name: 's', nodes: [0] }] };
  if (skin) {
    const nb = skin.bones.length; const nodes = [{ name: 'animal', mesh: 0, skin: 0 }];
    // bone nodes are children of a 'rig' root node that is a sibling of the mesh node (standard: the skeleton root is a scene node)
    const kids = skin.bones.map(() => []); const roots = [];
    skin.bones.forEach((b, i) => (b.parent >= 0 ? kids[b.parent].push(i + 1) : roots.push(i + 1)));
    skin.bones.forEach((b, i) => { const nd = { name: b.name, translation: b.t.map((x) => Math.round(x * 1e6) / 1e6) }; if (b.tip) nd.extras = { tip: b.tip.map((x) => Math.round(x * 1e6) / 1e6) }; if (kids[i].length) nd.children = kids[i]; nodes.push(nd); });
    // inverse bind matrices: pure translation (identity rotations): IBM = T(-worldPos); bones with .ibm (T / A source bodies, arm bones only) carry the bind rotation too
    const world = skin.bones.map(() => [0, 0, 0]); skin.bones.forEach((b, i) => { const p = b.parent >= 0 ? world[b.parent] : [0, 0, 0]; world[i] = [p[0] + b.t[0], p[1] + b.t[1], p[2] + b.t[2]]; });
    const ibm = new Float32Array(nb * 16); world.forEach((w, i) => { const o = i * 16; if (skin.bones[i].ibm) { ibm.set(skin.bones[i].ibm, o); return; } /* T / A bind (skeleton.mjs bindIbms) */ ibm[o] = ibm[o + 5] = ibm[o + 10] = ibm[o + 15] = 1; ibm[o + 12] = -w[0]; ibm[o + 13] = -w[1]; ibm[o + 14] = -w[2]; });
    const ia = addAcc(ibm, 'MAT4', 5126, 0);
    json.skins = [{ name: 'rig', ...(skin.extras ? { extras: skin.extras } : {}), inverseBindMatrices: ia, joints: skin.bones.map((_, i) => i + 1), skeleton: roots[0] }];
    json.nodes = nodes; json.scenes[0].nodes = [0, ...roots];
  } else json.nodes = [{ name: 'animal', mesh: 0 }];
  json.buffers[0].byteLength = off;
  const jb = Buffer.from(JSON.stringify(json), 'utf8'); const jpad = (4 - (jb.length % 4)) % 4; const jchunk = Buffer.concat([jb, Buffer.alloc(jpad, 0x20)]);
  const bin = Buffer.concat(chunks); const total = 12 + 8 + jchunk.length + 8 + bin.length; const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jchunk.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  writeFileSync(file, Buffer.concat([head, jh, jchunk, bh, bin]));
}
