// Unpack the Tripo GLBs of the uranus runs (design/concepts/moon/profile-art/spent-uranus-model-<id>.json) into apps/web/public/uranus-balloon/<name>.glb, the texture re-encoded as webp (1024 px, My Balloon 2048):  M3D_TOOLS=<dir with sharp> node scripts/profileart/uranus-unpack.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const D = 'design/concepts/moon/profile-art', N = { uranusTB1: 'bati-top', uranusTB2: 'bati-saucer', uranusT1: 'my', uranusT2a: 'oshi-a', uranusT2b: 'oshi-b', uranusT2c: 'oshi-c', uranusT3: 'stair', uranusT5: 'plinth', uranusT8: 'shelf', uranusT9: 'bear', uranusT10: 'diorama' };
for (const [id, n] of Object.entries(N)) {
  const f = `${D}/spent-uranus-model-${id}.json`; if (!existsSync(f)) continue;
  const b = Buffer.from(JSON.parse(readFileSync(f, 'utf8')).glb_base64, 'base64'); const l = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + l)), bin = b.subarray(28 + l);
  const px = n === 'my' ? 2048 : 1024; const views = [];
  for (let i = 0; i < g.bufferViews.length; i++) { const v = g.bufferViews[i]; let d = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); const im = g.images?.find((x) => x.bufferView === i); if (im) { d = await sharp(d).resize(px, px, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer(); im.mimeType = 'image/webp'; } views.push(d); }
  let off = 0; const parts = []; views.forEach((d, i) => { g.bufferViews[i].byteOffset = off; g.bufferViews[i].byteLength = d.length; const pad = (4 - (d.length % 4)) % 4; parts.push(d, Buffer.alloc(pad)); off += d.length + pad; }); g.buffers[0].byteLength = off;
  for (const t of g.textures ?? []) if (t.source !== undefined) { t.extensions = { EXT_texture_webp: { source: t.source } }; delete t.source; }
  g.extensionsUsed = [...new Set([...(g.extensionsUsed ?? []), 'EXT_texture_webp'])]; g.extensionsRequired = [...new Set([...(g.extensionsRequired ?? []), 'EXT_texture_webp'])];
  let js = Buffer.from(JSON.stringify(g)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const body = Buffer.concat(parts); const h = Buffer.alloc(20), h2 = Buffer.alloc(8); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + body.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); h2.writeUInt32LE(body.length, 0); h2.write('BIN\0', 4);
  const o = Buffer.concat([h, js, h2, body]); writeFileSync(`apps/web/public/uranus-balloon/${n}.glb`, o); console.log(id, n, b.length, '->', o.length, 'tris', g.meshes.flatMap((m) => m.primitives).reduce((a, p) => a + g.accessors[p.indices].count / 3, 0));
}
