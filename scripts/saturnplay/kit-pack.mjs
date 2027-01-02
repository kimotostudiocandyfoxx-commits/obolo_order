// Pack a raw Tripo kit GLB (from scripts/profileart/saturn-unpack.mjs) for the explore scenes: base on y=0, centred in x/z (node translation, vertices untouched), base-colour jpeg shrunk to 512, writes <out>/<name>.glb + <name>.kit.json {size,tris}.
//   node scripts/saturnplay/kit-pack.mjs <raw.glb> <outdir> <name>      env: M3D_TOOLS (dir with node_modules/sharp)
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [src, out, name] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = readFileSync(src), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bo = 20 + jl + 8, bin = b.subarray(bo, bo + b.readUInt32LE(20 + jl));
const pa = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], mn = pa.min, mx = pa.max;
j.nodes[0].translation = [-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2];
const iv = j.images[0].bufferView, v = j.bufferViews[iv]; const jpg = await sharp(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)).resize(512, 512, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer();
const parts = []; let off = 0; j.bufferViews.forEach((bv, i) => { const d = i === iv ? jpg : bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength); const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } bv.byteOffset = off; bv.byteLength = d.length; parts.push(d); off += d.length; });
const nb = Buffer.concat(parts), padB = Buffer.alloc((4 - (nb.length % 4)) % 4); const binC = Buffer.concat([nb, padB]); j.buffers[0].byteLength = binC.length;
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const h = Buffer.alloc(12); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + binC.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.write('JSON', 4); const bh = Buffer.alloc(8); bh.writeUInt32LE(binC.length, 0); bh.write('BIN\0', 4);
writeFileSync(`${out}/${name}.glb`, Buffer.concat([h, jh, js, bh, binC]));
const tris = j.accessors.filter((a) => a.type === 'SCALAR').reduce((s, a) => s + a.count, 0) / 3;
writeFileSync(`${out}/${name}.kit.json`, JSON.stringify({ size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map((x) => +x.toFixed(3)), tris }));
console.log(name, 'tris', tris, 'size', mx.map((x, i) => +(x - mn[i]).toFixed(2)), 'bytes', 20 + js.length + binC.length);
