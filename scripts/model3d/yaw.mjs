// Turn a GLB about the y axis (degrees), in the vertex data: node scripts/model3d/yaw.mjs in.glb out.glb 180
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { flatten } = req('@gltf-transform/functions');
const [inp, outp, deg] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
await doc.transform(flatten());
const c = Math.cos((Number(deg) * Math.PI) / 180), s = Math.sin((Number(deg) * Math.PI) / 180);
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) for (const name of ['POSITION', 'NORMAL']) {
  const a = p.getAttribute(name); if (!a) continue; const v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]); }
}
await io.write(outp, doc);
