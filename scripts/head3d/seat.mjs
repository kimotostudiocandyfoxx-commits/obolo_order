// The head's seat on the body, computed by the job on R and stored with the head (`look.head3d.fit.seat`; every tier uses
// it). Same frame and skin rule as the lab scene (apps/web/components/lab/planetmini/scene.ts headOf): the Tripo head turned
// to face +z (yaw −90°), centred on its box in x / z, lowest point at y 0, height 1; skin = within ΔRGB 48 of the median of
// the front-most face vertices. The geometry rule itself is packages/shared/src/head3dSeat.ts (seatHead, seatQa).
//   node scripts/head3d/seat.mjs r.glb neckY [eyeY eyeFrac]   -> the HeadMeasure JSON (jaw, face, neck, skull)
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));

export async function headFrameOf(file) {
  const { NodeIO } = req('@gltf-transform/core');
  const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
  const { MeshoptDecoder } = req('meshoptimizer');
  const sharp = req('sharp');
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file);
  const P = [], C = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0');
      const tex = prim.getMaterial()?.getBaseColorTexture();
      let img = null, W = 0, H = 0;
      if (tex) {
        const r = await sharp(Buffer.from(tex.getImage())).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
        (img = r.data), (W = r.info.width), (H = r.info.height);
      }
      const v = [], q = [];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14];
        P.push(-z, y, x); // yaw −90°: Tripo's front +x becomes +z
        uv.getElement(i, q);
        const tx = Math.min(W - 1, Math.max(0, Math.floor(q[0] * W))), ty = Math.min(H - 1, Math.max(0, Math.floor(q[1] * H)));
        const k = (ty * W + tx) * 4;
        C.push(img ? [img[k], img[k + 1], img[k + 2]] : [128, 128, 128]);
      }
    }
  }
  const n = P.length / 3;
  let mn = [9, 9, 9], mx = [-9, -9, -9];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) (mn[k] = Math.min(mn[k], P[i * 3 + k])), (mx[k] = Math.max(mx[k], P[i * 3 + k]));
  const Hh = mx[1] - mn[1], cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
  const F = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) (F[i * 3] = (P[i * 3] - cx) / Hh), (F[i * 3 + 1] = (P[i * 3 + 1] - mn[1]) / Hh), (F[i * 3 + 2] = (P[i * 3 + 2] - cz) / Hh);
  // skin reference: front-most vertices at mid face height (median), as the scene does
  let zMax = -9;
  for (let i = 0; i < n; i++) zMax = Math.max(zMax, F[i * 3 + 2]);
  const cand = [];
  for (let i = 0; i < n; i++) { const y = F[i * 3 + 1]; if (y > 0.3 && y < 0.55 && F[i * 3 + 2] > zMax - 0.12) cand.push(C[i]); }
  let ref = [200, 150, 120];
  if (cand.length) { const med = (k) => cand.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(cand.length / 2)]; ref = [med(0), med(1), med(2)]; }
  const skin = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const [r, g, b] = C[i]; skin[i] = Math.hypot(r - ref[0], g - ref[1], b - ref[2]) < 48 && r >= g && g >= b - 10 ? 1 : 0; }
  return { pos: F, skin };
}

/** the head's measure (head frame; stored with the head as look.head3d.fit.measure) */
export async function measureOf(file, neckY, eyes) {
  const { measureHead } = await import(new URL('../../packages/shared/dist/head3dSeat.js', import.meta.url).href);
  const f = await headFrameOf(file);
  return measureHead({ ...f, neckY, ...(eyes ? { eyeY: eyes.eyeY, eyeFrac: eyes.eyeFrac } : {}) });
}

/** the seat on the robe body and its QA for a stored measure (k from the face-based size rule, as the scene's size gate) */
export async function seatCheck(measure, eyes) {
  const { seatOnBody, seatQa, ROBE_BODY } = await import(new URL('../../packages/shared/dist/head3dSeat.js', import.meta.url).href);
  const R_TARGET = 0.183;
  // round 4: the eyes sit at ROBE_BODY.eyeH, so the face-size rule is interocular = R_TARGET * eyeH
  const k = ROBE_BODY.eyeH != null && measure.eye ? (R_TARGET * ROBE_BODY.eyeH) / eyes.eyeFrac : (R_TARGET * (ROBE_BODY.collarTop + ROBE_BODY.chinLift)) / (eyes.eyeFrac - R_TARGET * (eyes.eyeY - measure.jawY));
  const s = seatOnBody(measure, k, ROBE_BODY);
  const q = seatQa(s);
  const r4 = (v) => +v.toFixed(4);
  return { ...q, k: r4(k), faceOverChest: r4(s.world.faceOverChest), chinGap: r4(s.world.chinGap), neckOff: r4(s.world.neckOff), rimPush: r4(s.world.rimPush), eyeH: r4(s.world.eyeH), chinRaise: r4(s.world.chinRaise), rimClear: r4(s.world.rimClear), jawClamped: measure.jawClamped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, neckY, eyeY, eyeFrac] = process.argv.slice(2);
  console.log(JSON.stringify(await measureOf(file, Number(neckY), eyeY ? { eyeY: Number(eyeY), eyeFrac: Number(eyeFrac) } : null)));
}
