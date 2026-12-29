// leg integrity for seated poses (CPU): triangles whose vertices are leg-dominant in the PUBLISHED skin and whose longest edge grew by more than x (default 2.0) against the bind pose = the torn / spiky thigh. Also the hem flip %.
//   node qa/seatstretch.mjs <poses-dir> [animals] [variant] [x=2]
process.env.NO_MAIN = '1'; const { loadModel, skinPose } = await import('./cpurender.mjs'); const { variantOf, hemFlips } = await import('./seatflip.mjs'); import { readFileSync } from 'node:fs';
const [dir, an = 'dog,cat,rabbit,sheep,wolf,deer,hamster,koala', variant = 'base', X = '2'] = process.argv.slice(2);
for (const form of ['jupiter', 'mercury']) { const row = []; let sum = 0, fs = 0;
  for (const a of an.split(',')) { const M = await loadModel(a, 'glb'); const V = await variantOf(M, variant); const nm = M.bones.map((b) => b.name); const I = M.m.index, P = M.m.position; const n = P.length / 3; const leg = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (/^(upperLeg|lowerLeg|foot)/.test(nm[M.joints[i * 4 + k]])) w += M.weights[i * 4 + k]; leg[i] = w > 0.5 ? 1 : 0; }
    const e = (A, a, b) => Math.hypot(A[a * 3] - A[b * 3], A[a * 3 + 1] - A[b * 3 + 1], A[a * 3 + 2] - A[b * 3 + 2]); let worst = 0, fw = 0, tris = 0;
    for (const [, pz] of JSON.parse(readFileSync(`${dir}/${form}-${a}.json`))) { const { pos } = skinPose({ ...M, ...V }, pz); let bad = 0; tris = 0; for (let t = 0; t < I.length; t += 3) { const a0 = I[t], b0 = I[t + 1], c0 = I[t + 2]; if (leg[a0] + leg[b0] + leg[c0] < 2) continue; tris++; const g = Math.max(e(pos, a0, b0) / (e(P, a0, b0) + 1e-6), e(pos, b0, c0) / (e(P, b0, c0) + 1e-6), e(pos, c0, a0) / (e(P, c0, a0) + 1e-6)); if (g > +X) bad++; } worst = Math.max(worst, bad); const r = hemFlips(M, pos); fw = Math.max(fw, (100 * r.flipped) / r.tris); }
    row.push(`${a} ${worst}/${tris}`); sum += worst; fs += fw; }
  console.log(form.padEnd(8), 'stretched leg tris', row.join('  '), ' sum', sum, ' mean flip%', (fs / an.split(',').length).toFixed(2)); }
