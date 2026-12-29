// seated poses for the CPU renderer / flip counter (qa/cpurender.mjs, qa/seatflip.mjs): the REAL riding maths (lib/rider/ridePose.ts: ridePose + legIK + the tune sets) sampled over the 4 s flight loop, no mount / GL.
// The feet are planted on the hips-relative ankle target (footDy), i.e. the mount's surface clamp is ignored (the browser harness measures that part).
//   node seatpose.js <form jupiter|mercury> <animal> <out.json> [n=8] [tuneJson={}]      bundle + run with qa/seatpose.sh
import { writeFileSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BONE_NAMES, dimsFromRest, type V3 } from '@/lib/animal3d-rig/skeleton';
import { BOWL_TUNE, Lag, RIDE_DEFAULT, legIK, ridePose, type RideTune } from '@/lib/rider/ridePose';
// @ts-expect-error plain node script
import { jointsOf } from '../skeleton.mjs';
const [form, animal, out, nArg = '8', tuneArg = '{}'] = process.argv.slice(2); const n = +nArg;
const fits = JSON.parse(readFileSync(process.env.RIG_FITS as string, 'utf8')); const fit = fits[animal];
const { J, tips } = jointsOf(fit) as { J: Record<string, V3>; tips: Record<string, V3> };
const dims = dimsFromRest({ ...J, footLtip: tips.footL }, { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1, ...(fit.gait ?? {}) });
const tune: RideTune = { ...RIDE_DEFAULT, armK: Math.min(1, Math.max(0.15, dims.gait.armSwing)), ...(form === 'mercury' ? BOWL_TUNE : {}), ...JSON.parse(tuneArg) };
// the flight loop (rider.ts flightAt, k = 1.6) in the rider frame (no bank): vel / acc by finite differences, the lag channels like Rider.update
const K = 1.6, w = (2 * Math.PI) / 4; const pos = (t: number) => new THREE.Vector3(0.2 * K * Math.sin(w * t), 0.09 * K * Math.sin(2 * w * t), 0.1 * K * Math.sin(w * t + 0.8));
const lagP = new Lag(), lagR = new Lag(), lagB = new Lag(70, 9); const eul = new THREE.Euler(0, 0, 0, 'YXZ'); const dt = 1 / 30; const s = 1.0 * 0.54 / 0.54; // height / unit
const frames: [string, Record<string, unknown>][] = []; let pv = new THREE.Vector3(); let sp = 0; const want = Array.from({ length: n }, (_, i) => 4 + (i * 4) / n); // second loop (the lags have settled)
for (let step = 0, t = 0; step < 4 * 30 * 2; step++, t += dt) {
  const v = pos(t + dt).sub(pos(t)).divideScalar(dt / (1 / Math.max(1e-6, s))); const a = v.clone().sub(pv).divideScalar(dt); pv = v; sp += (Math.min(1, v.length() / 1.2) - sp) * Math.min(1, dt * 3); const an = a.clone().multiplyScalar(0.05);
  const p = lagP.step(-an.z * 0.12, dt), rl = lagR.step(an.x * 0.12, dt), b = lagB.step(an.y * 0.12, dt);
  if (!(want.length && t + 1e-9 >= want[0])) continue; want.shift();
  const pose = ridePose(tune, { t, vel: [v.x, v.y, v.z], acc: [a.x, a.y, a.z], flap: (t * 6.5) / (2 * Math.PI), speed01: sp }, { pitch: p, roll: rl, bob: b });
  const q: Record<string, number[]> = {}; for (const nm of BONE_NAMES) { const e = pose.e[nm]; const Q = new THREE.Quaternion(); if (e) Q.setFromEuler(eul.set(e[0], e[1], e[2])); q[nm] = [Q.x, Q.y, Q.z, Q.w]; }
  const hp = new THREE.Vector3(dims.hips[0] + pose.hips[0], dims.hips[1] + pose.hips[1], dims.hips[2] + pose.hips[2]); const Rp = new THREE.Quaternion(q.hips[0], q.hips[1], q.hips[2], q.hips[3]);
  for (const side of [1, -1] as const) { const f = side === 1 ? tune.footL : tune.footR; const mx = dims.hips[0] + f[0], mz = dims.hips[2] + f[1] + 0.012 * Math.sin(t * 1.3 + side); const my = hp.y + (tune.footDy ?? -0.03);
    const ik = legIK(dims, hp, Rp, side, new THREE.Vector3(mx, my, mz), new THREE.Vector3(...(side === 1 ? tune.poleL : tune.poleR)), 0); const S = side === 1 ? 'L' : 'R';
    q['upperLeg' + S] = ik.upper.toArray().slice(0, 4); q['lowerLeg' + S] = ik.lower.toArray().slice(0, 4); q['foot' + S] = ik.foot.toArray().slice(0, 4); }
  (q as Record<string, unknown>).__hips = pose.hips; frames.push([`${form} ${animal} t${t.toFixed(2)}`, q]);
}
writeFileSync(out, JSON.stringify(frames));
