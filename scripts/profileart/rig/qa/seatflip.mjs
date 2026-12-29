// hem-flip counter for seated poses (CPU, no browser): same definition as lib/rider/clipCheck.flipReport (hem-dominant triangles whose skinned face normal points against the bind one), but the hem triangle set is fixed by the
// PUBLISHED weights so a re-skinned variant is comparable with the base.
//   node qa/seatflip.mjs <poses-dir> [animals] [variant=base|seat|seat:{opts json}]    poses-dir holds <form>-<animal>.json from qa/seatpose.sh (which also bundles lib/rider/seatedSkin.ts)
process.env.NO_MAIN = '1'; const { loadModel, skinPose } = await import('./cpurender.mjs'); import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const SKIN = process.env.SEATSKIN_BUNDLE ?? '/tmp/claude-0/seathem-out/seatskin.mjs';
export async function variantOf(M, variant = 'base') {
  if (variant === 'base') return { weights: M.weights, joints: M.joints };
  const { seatedSkin } = await import(pathToFileURL(SKIN).href); const nm = M.bones.map((b) => b.name); const hp = M.bones[nm.indexOf('hips')].world, ul = M.bones[nm.indexOf('upperLegL')].world; const axis = { x0: hp[0], dx: ul[0] - hp[0], z: ul[2] }; const r = seatedSkin(M.joints, M.weights, M.m.position, nm, { axis, ...(variant.startsWith('seat:') ? JSON.parse(variant.slice(5)) : {}) }, M.m.index); return { weights: r.weight, joints: r.index };
}
export function hemFlips(M, pos, re = /^hem/) {
  const { m, bones } = M; const weights = M.weights, joints = M.joints; const n = m.position.length / 3; const hem = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (re.test(bones[joints[i * 4 + k]].name)) w += weights[i * 4 + k]; hem[i] = w > 0.5 ? 1 : 0; }
  const I = m.index, P = m.position; const nrm = (A, a, b, c) => { const e1 = [A[b * 3] - A[a * 3], A[b * 3 + 1] - A[a * 3 + 1], A[b * 3 + 2] - A[a * 3 + 2]], e2 = [A[c * 3] - A[a * 3], A[c * 3 + 1] - A[a * 3 + 1], A[c * 3 + 2] - A[a * 3 + 2]]; return [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; };
  let tris = 0, flipped = 0; for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (hem[a] + hem[b] + hem[c] < 2) continue; tris++; const n0 = nrm(P, a, b, c), n1 = nrm(pos, a, b, c); if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0) flipped++; }
  return { tris, flipped };
}
if (process.argv[1].endsWith('seatflip.mjs')) {
  const [dir, an = 'dog,cat,rabbit,sheep,wolf,deer,hamster,koala', variant = 'base'] = process.argv.slice(2); let sum = { jupiter: 0, mercury: 0 };
  for (const form of ['jupiter', 'mercury']) { const row = []; for (const a of an.split(',')) { const M = await loadModel(a, 'glb'); const { weights, joints } = await variantOf(M, variant); const poses = JSON.parse(readFileSync(`${dir}/${form}-${a}.json`)); let worst = 0;
    for (const [, pz] of poses) { const { pos } = skinPose({ ...M, weights, joints }, pz); const r = hemFlips(M, pos, process.env.FLIPSET ? new RegExp(process.env.FLIPSET) : /^hem/); worst = Math.max(worst, (100 * r.flipped) / r.tris); } row.push(`${a} ${worst.toFixed(1)}`); sum[form] += worst; }
    console.log(form, row.join('  '), ' mean', (sum[form] / an.split(',').length).toFixed(2)); }
}
