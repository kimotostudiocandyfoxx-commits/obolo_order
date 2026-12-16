// Skinned member body: plain.glb + skin.json (skin_weights.py) -> glTF with 14 bones, a head socket and clips
// (idle, walk, run, wave, cheer). The body, hood and ears move with the bones; a head mesh attaches to node `head_socket`.
//   node scripts/model3d/build_rig.mjs DIR out.glb
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = req('meshoptimizer');
const { quantize, meshopt, prune } = req('@gltf-transform/functions');
const [dir, out, ...flags] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(`${dir}/plain.glb`);
const sk = JSON.parse(readFileSync(`${dir}/skin.json`, 'utf8'));
const root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const meshNode = root.listNodes()[0];
const prim = root.listMeshes()[0].listPrimitives()[0];
const N = prim.getAttribute('POSITION').getCount();
// positions in world space (node scale/translation baked), identity node
prim.getAttribute('POSITION').setArray(new Float32Array(sk.positions));
meshNode.setTranslation([0, 0, 0]).setScale([1, 1, 1]);
const nrm = prim.getAttribute('NORMAL'); if (nrm) prim.setAttribute('NORMAL', null);
prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint16Array(sk.joints)).setBuffer(buf));
prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(sk.weights)).setBuffer(buf));

// bones
const nodes = {}; const order = [];
for (const b of sk.bones) {
  const n = doc.createNode(b.name);
  const pj = b.parent ? sk.bones.find((x) => x.name === b.parent).joint : [0, 0, 0];
  n.setTranslation([b.joint[0] - pj[0], b.joint[1] - pj[1], b.joint[2] - pj[2]]);
  nodes[b.name] = n; order.push(n);
  if (b.parent) nodes[b.parent].addChild(n);
}
const sock = doc.createNode('head_socket').setTranslation([0, 0.085, 0]); nodes.head.addChild(sock);
scene.addChild(nodes.root);
const ibm = new Float32Array(order.length * 16);
sk.bones.forEach((b, i) => { ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.joint[0], -b.joint[1], -b.joint[2], 1], i * 16); });
const skin = doc.createSkin('member').setSkeleton(nodes.root).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
order.forEach((n) => skin.addJoint(n));
meshNode.setSkin(skin);

// ---- clips ----
const FPS = 30;
const qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const E = (x = 0, y = 0, z = 0) => qm(qm(qx(x), qy(y)), qz(z));
const S = Math.sin, C = Math.cos, mx = (a) => Math.max(0, a);
// pose(phase) -> { boneName: euler [x,y,z] , hips_t: [x,y,z] }. forward is +z; rotation +x swings a hanging limb BACK, bends a knee back, leans the torso FORWARD.
const CLIPS = {
  idle: { T: 3.2, f: (p) => ({
    chest: [0.018 * S(p), 0, 0], spine: [0.01 * S(p + 0.6), 0, 0.01 * S(p)], head: [0.025 * S(p + 1.0), 0.06 * S(p), 0.015 * S(p + 0.5)],
    uarm_L: [0, 0, 0.035 * S(p + 1.2)], uarm_R: [0, 0, -0.035 * S(p + 1.2)], farm_L: [0, 0, 0.04 * S(p + 1.6)], farm_R: [0, 0, -0.04 * S(p + 1.6)],
    hips_t: [0, 0.004 * S(2 * p), 0] }) },
  walk: { T: 1.0, f: (p) => ({
    hips: [0, 0.05 * S(p), 0.06 * S(p)], spine: [0.04, 0.09 * S(p), -0.035 * S(p)], chest: [0, -0.04 * S(p), 0], head: [-0.03, -0.045 * S(p), 0.0],
    thigh_L: [-0.6 * S(p), 0, 0], thigh_R: [0.6 * S(p), 0, 0],
    foot_L: [0.15 + 0.75 * mx(S(p - 0.3)), 0, 0], foot_R: [0.15 + 0.75 * mx(-S(p - 0.3)), 0, 0],
    uarm_L: [0.34 * S(p), 0, 0.03], uarm_R: [-0.34 * S(p), 0, -0.03], farm_L: [-0.18 - 0.2 * mx(-S(p)), 0, 0], farm_R: [-0.18 - 0.2 * mx(S(p)), 0, 0],
    hips_t: [0.012 * S(p), 0.012 * C(2 * p), 0] }) },
  run: { T: 0.62, f: (p) => ({
    hips: [0, 0, 0.05 * S(p)], spine: [0.18, 0.10 * S(p), -0.05 * S(p)], chest: [0.05, -0.08 * S(p), 0], head: [-0.14, -0.07 * S(p), 0],
    thigh_L: [-0.75 * S(p), 0, 0], thigh_R: [0.75 * S(p), 0, 0],
    foot_L: [0.2 + 1.35 * mx(S(p - 0.4)), 0, 0], foot_R: [0.2 + 1.35 * mx(-S(p - 0.4)), 0, 0],
    uarm_L: [0.7 * S(p), 0, 0.05], uarm_R: [-0.7 * S(p), 0, -0.05], farm_L: [-0.95, 0, 0], farm_R: [-0.95, 0, 0],
    hips_t: [0.018 * S(p), 0.035 * Math.abs(C(p)) - 0.01, 0] }) },
  wave: { T: 1.6, f: (p) => ({
    chest: [0.01 * S(p), 0.05 * S(p), 0], head: [0.02, 0.16 + 0.04 * S(p), -0.12], hips: [0, 0, 0.012 * S(p)],
    uarm_R: [0, 0, -2.35 + 0.05 * S(p)], farm_R: [0, 0, -0.3 - 0.5 * S(2 * p)],
    uarm_L: [0, 0, 0.03 * S(p + 1)], farm_L: [0, 0, 0.03], hips_t: [0, 0.004 * S(2 * p), 0] }) },
  cheer: { T: 1.0, f: (p) => ({
    chest: [-0.12, 0, 0], head: [-0.16, 0.12 * S(p), 0.06 * S(p)], spine: [-0.06, 0, 0],
    uarm_L: [0, 0, 2.15 + 0.1 * S(2 * p)], uarm_R: [0, 0, -2.15 - 0.1 * S(2 * p)], farm_L: [0, 0, 0.25 + 0.2 * S(2 * p)], farm_R: [0, 0, -0.25 - 0.2 * S(2 * p)],
    thigh_L: [-0.25 * mx(S(p)), 0, 0], thigh_R: [-0.25 * mx(S(p)), 0, 0], foot_L: [0.45 * mx(S(p)), 0, 0], foot_R: [0.45 * mx(S(p)), 0, 0],
    hips_t: [0, 0.045 * (1 - C(2 * p)) * 0.5 + 0.0, 0] }) },
};
const REST_HIPS = sk.bones.find((b) => b.name === 'hips').joint.slice(); // hips node translation is relative to root (0,0,0) -> rest = joint
for (const [name, { T, f }] of Object.entries(CLIPS)) {
  const frames = Math.round(T * FPS);
  const times = new Float32Array(frames + 1);
  const rot = {}; const hipsT = new Float32Array((frames + 1) * 3);
  for (let i = 0; i <= frames; i++) {
    times[i] = (i / frames) * T;
    const pose = f((2 * Math.PI * i) / frames);
    for (const b of sk.bones) {
      if (b.name === 'root') continue;
      const e = pose[b.name] || [0, 0, 0];
      (rot[b.name] ||= new Float32Array((frames + 1) * 4)).set(E(...e), i * 4);
    }
    const ht = pose.hips_t || [0, 0, 0];
    hipsT.set([REST_HIPS[0] + ht[0], REST_HIPS[1] + ht[1], REST_HIPS[2] + ht[2]], i * 3);
  }
  const anim = doc.createAnimation(name);
  const inp = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf);
  for (const [bn, arr] of Object.entries(rot)) {
    const s = doc.createAnimationSampler().setInput(inp).setOutput(doc.createAccessor().setType('VEC4').setArray(arr).setBuffer(buf)).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes[bn]).setTargetPath('rotation').setSampler(s));
  }
  const ts = doc.createAnimationSampler().setInput(inp).setOutput(doc.createAccessor().setType('VEC3').setArray(hipsT).setBuffer(buf)).setInterpolation('LINEAR');
  anim.addSampler(ts).addChannel(doc.createAnimationChannel().setTargetNode(nodes.hips).setTargetPath('translation').setSampler(ts));
}
if (flags.includes('--plain')) { await io.write(out, doc); } else {
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(out, doc);
}
console.log('skinned', N, 'verts', sk.bones.length, 'bones', Object.keys(CLIPS).join(','));
