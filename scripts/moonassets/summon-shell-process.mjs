// Raw Tripo summon-pad shell GLB -> apps/web/public/lab/moon/summon_shell.glb:
//   yaw so the hinge is at the BACK (-z), scaled so the bowl is --width wide, base at y = 0, the LID split into its own node 'lid' whose origin is the hinge line (rotate node.rotation.x
//   to swing it), the bowl kept open and flat-bottomed, <= --tris triangles, texture <= --tex px graded toward the pad palette (a touch deeper and warmer), a darker warm rose rim
//   line by vertex colours (contrast against the pale quilt floor), meshopt-compressed. extras on the scene: { hinge, lidAngle, floorY, rimY, tris }.
//   node scripts/moonassets/summon-shell-process.mjs raw.glb out.glb [--tris 1900] [--width 2.3] [--tex 1024] [--yaw -90]   env: M3D_TOOLS
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { statSync } from 'node:fs';
import { dropSlivers, crossingEdges, boundaryEdges, centroid, classifyLidByVertices, frontRimY, hingeOf, lidAngle, rimColour, rimWeight, subset, widthScale } from './summonShellMath.mjs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO, Document } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dequantize, weld, dedup, prune, flatten, join: joinMeshes, simplify, meshopt, getBounds } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [inp, out, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.includes(`--${k}`) ? Number(rest[rest.indexOf(`--${k}`) + 1]) : d);
const TRIS = arg('tris', 1900), WIDTH = arg('width', 2.3), TEX = arg('tex', 1024), YAW = arg('yaw', -90) * Math.PI / 180;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
await doc.transform(dequantize(), dedup(), flatten(), joinMeshes(), weld({ tolerance: 0.00001 }));
const count = () => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
const before = count();
if (before > TRIS) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.02, lockBorder: false }));
await doc.transform(prune());
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0');
const pos = Array.from(P.getArray()), nor = Array.from(N.getArray()), uv = Array.from(U.getArray()), idx = Array.from(prim.getIndices().getArray());
// yaw (positions + normals), centre on the bowl, base at y = 0, scale
const c = Math.cos(YAW), s = Math.sin(YAW);
for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2]; pos[i] = x * c + z * s; pos[i + 2] = -x * s + z * c; const nx = nor[i], nz = nor[i + 2]; nor[i] = nx * c + nz * s; nor[i + 2] = -nx * s + nz * c; }
let minY = Infinity; for (let i = 1; i < pos.length; i += 3) minY = Math.min(minY, pos[i]);
// rim height: the front half's top (z above 20 % of the depth from the front)
let zmin = Infinity, zmax = -Infinity; for (let i = 2; i < pos.length; i += 3) { zmin = Math.min(zmin, pos[i]); zmax = Math.max(zmax, pos[i]); }
const rimRaw = frontRimY(pos, idx, zmin + (zmax - zmin) * 0.55);
// the bowl centre in x / z: the middle of the bowl-height vertices
let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] <= rimRaw) { bx0 = Math.min(bx0, pos[i]); bx1 = Math.max(bx1, pos[i]); bz0 = Math.min(bz0, pos[i + 2]); bz1 = Math.max(bz1, pos[i + 2]); }
const K = widthScale(pos, rimRaw, WIDTH), cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - cx) * K; pos[i + 1] = (pos[i + 1] - minY) * K; pos[i + 2] = (pos[i + 2] - cz) * K; }
const rimY = (rimRaw - minY) * K;
const cut = { y: rimY + 0.01, seam: crossingEdges(pos, idx, rimY + 0.01) }; // the lid starts at the rim: triangles with two corners above it
const isLid = classifyLidByVertices(pos, idx, cut.y);
// vertex colours: the warm rose rim line
const rMax = Math.max(...[...Array(pos.length / 3).keys()].map((i) => Math.hypot(pos[i * 3], pos[i * 3 + 2])).filter((_, i) => pos[i * 3 + 1] <= rimY + 0.02));
const col = new Array((pos.length / 3) * 3);
for (let i = 0; i < pos.length / 3; i++) { const w = rimWeight(pos[i * 3 + 1], Math.hypot(pos[i * 3], pos[i * 3 + 2]), rimY, rMax); const cc = rimColour(w); col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2]; }
const attrs = { pos: { arr: pos, n: 3 }, nor: { arr: nor, n: 3 }, uv: { arr: uv, n: 2 }, col: { arr: col, n: 3 } };
const bowl = subset(attrs, idx, isLid, 0), lid = subset(attrs, idx, isLid, 1);
// the triangles that straddle the cut (long thin shards) would stand up at the hinge once the lid swings away: the bowl's own straddlers are dropped, and slivers in both parts
const MAXE = arg('maxedge', 99);
for (const part of [bowl, lid]) part.idx = dropSlivers(part.pos, part.idx, MAXE, 0.0005);
bowl.idx = bowl.idx.filter((_, k, a) => { const t = Math.floor(k / 3) * 3; return [0, 1, 2].every((j) => bowl.pos[a[t + j] * 3 + 1] <= cut.y + 0.02); });
const hinge = hingeOf(lid.pos);
// the lid's vertices are moved so that the hinge line is the node's origin
for (let i = 0; i < lid.pos.length; i += 3) { lid.pos[i + 1] -= hinge.y; lid.pos[i + 2] -= hinge.z; }
const angle = lidAngle(lid.pos, { y: 0, z: 0 });
// the bowl's floor under the middle (the hologram / the friend's feet): the highest bowl triangle centroid within 0.3 of the middle below the rim
let floorY = -Infinity; for (let t = 0; t < bowl.idx.length / 3; t++) { const q = centroid(bowl.pos, bowl.idx, t); if (Math.hypot(q[0], q[2]) < 0.3 && q[1] < rimY && q[1] > floorY) floorY = q[1]; }
// the new document: root 'summonShell' > 'bowl', 'lid' (origin on the hinge)
const outDoc = new Document();
const buf = outDoc.createBuffer();
const tex0 = doc.getRoot().listMaterials()[0].getBaseColorTexture();
const mat0 = doc.getRoot().listMaterials()[0];
// the graded texture: a touch deeper and warmer, <= TEX px
const raw = tex0.getImage();
const graded = await sharp(Buffer.from(raw)).resize(TEX, TEX, { fit: 'inside' }).modulate({ brightness: 0.95, saturation: 1.12 }).linear([1.0, 0.95, 0.96], [0, 0, 0]).jpeg({ quality: 82 }).toBuffer();
const texture = outDoc.createTexture('shellTex').setImage(new Uint8Array(graded)).setMimeType('image/jpeg');
const material = outDoc.createMaterial('shell').setBaseColorTexture(texture).setRoughnessFactor(1).setMetallicFactor(0).setBaseColorFactor(mat0.getBaseColorFactor());
const mk = (name, d) => {
  const accessor = (arr, type, Ctor) => outDoc.createAccessor().setBuffer(buf).setType(type).setArray(new Ctor(arr));
  const p = outDoc.createPrimitive().setMaterial(material)
    .setAttribute('POSITION', accessor(d.pos, 'VEC3', Float32Array)).setAttribute('NORMAL', accessor(d.nor, 'VEC3', Float32Array))
    .setAttribute('TEXCOORD_0', accessor(d.uv, 'VEC2', Float32Array)).setAttribute('COLOR_0', accessor(d.col, 'VEC3', Float32Array))
    .setIndices(accessor(d.idx, 'SCALAR', Uint16Array));
  return outDoc.createNode(name).setMesh(outDoc.createMesh(name).addPrimitive(p));
};
const root = outDoc.createNode('summonShell');
const bowlNode = mk('bowl', bowl), lidNode = mk('lid', lid);
lidNode.setTranslation([0, hinge.y, hinge.z]);
root.addChild(bowlNode); root.addChild(lidNode);
const scene = outDoc.createScene('shell').addChild(root);
const tris = (bowl.idx.length + lid.idx.length) / 3;
scene.setExtras({ hinge: [0, +hinge.y.toFixed(4), +hinge.z.toFixed(4)], lidAngle: +angle.toFixed(4), floorY: +floorY.toFixed(4), rimY: +rimY.toFixed(4), tris, width: WIDTH });
await outDoc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, outDoc);
const d2 = await io.read(out);
const bb = getBounds(d2.getRoot().listScenes()[0]);
console.log(JSON.stringify({ out, trisBefore: before, tris, bowlTris: bowl.idx.length / 3, lidTris: lid.idx.length / 3, bytes: statSync(out).size, hinge, lidAngleDeg: +(angle * 180 / Math.PI).toFixed(1), floorY, rimY, cutY: +cut.y.toFixed(3), seamEdges: cut.seam, bowlBoundaryEdges: boundaryEdges(bowl.pos, bowl.idx), lidBoundaryEdges: boundaryEdges(lid.pos, lid.idx), min: bb.min.map((v) => +v.toFixed(3)), max: bb.max.map((v) => +v.toFixed(3)) }));
