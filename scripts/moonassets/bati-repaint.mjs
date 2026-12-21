// Repaint the Moon Bati's colours (no paid call). Two modes:
//   node bati-repaint.mjs dump in.glb work/        -> work/geo.json (per node: positions, normals, uvs, indices), work/atlas.jpg
//   node bati-repaint.mjs pack in.glb work/ out.glb -> reads work/body.jpg (new atlas), work/wingL.png, work/wingR.png (own wing textures), work/wing-uv.json (wing UVs), writes out.glb
// bati-repaint.py does the picture work in between. env: M3D_TOOLS
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [mode, inp, work, out] = process.argv.slice(2);
mkdirSync(work, { recursive: true });
const d = await io.read(inp);
const nodes = ['body', 'wingL', 'wingR'].map((n) => d.getRoot().listNodes().find((x) => x.getName() === n));
if (mode === 'dump') {
  const geo = {};
  for (const n of nodes) {
    const p = n.getMesh().listPrimitives()[0];
    const arr = (a) => Array.from(p.getAttribute(a).getArray());
    geo[n.getName()] = { t: n.getTranslation(), pos: arr('POSITION'), nor: arr('NORMAL'), uv: arr('TEXCOORD_0'), idx: Array.from(p.getIndices().getArray()) };
  }
  writeFileSync(`${work}/geo.json`, JSON.stringify(geo));
  writeFileSync(`${work}/atlas.jpg`, d.getRoot().listTextures()[0].getImage());
  console.log('dumped', Object.keys(geo).map((k) => `${k}:${geo[k].idx.length / 3}`).join(' '));
} else {
  const mat0 = nodes[0].getMesh().listPrimitives()[0].getMaterial();
  const tex0 = d.getRoot().listTextures()[0];
  tex0.setImage(readFileSync(`${work}/body.jpg`)).setMimeType('image/jpeg');
  const wuv = JSON.parse(readFileSync(`${work}/wing-uv.json`, 'utf8'));
  for (const [i, nm] of [[1, 'wingL'], [2, 'wingR']]) {
    const prim = nodes[i].getMesh().listPrimitives()[0];
    prim.getAttribute('TEXCOORD_0').setArray(new Float32Array(wuv[nm]));
    const tx = d.createTexture(nm).setImage(readFileSync(`${work}/${nm}.png`)).setMimeType('image/png');
    const m = d.createMaterial(nm).setBaseColorTexture(tx).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(0.5);
    prim.setMaterial(m);
  }
  const bg = JSON.parse(readFileSync(`${work}/body-geo.json`, 'utf8')); // body with the side triangles re-mapped to the gradient strip
  const bp = nodes[0].getMesh().listPrimitives()[0], buf = d.getRoot().listBuffers()[0];
  const mk = (name, arr, type, T = Float32Array) => d.createAccessor(name).setType(type).setArray(new T(arr)).setBuffer(buf);
  bp.setAttribute('POSITION', mk('p', bg.pos, 'VEC3')).setAttribute('NORMAL', mk('n', bg.nor, 'VEC3')).setAttribute('TEXCOORD_0', mk('u', bg.uv, 'VEC2')).setIndices(mk('i', bg.idx, 'SCALAR', Uint32Array));
  mat0.setDoubleSided(true);
  await io.write(out, d);
  console.log('packed', out, statSync(out).size);
}
