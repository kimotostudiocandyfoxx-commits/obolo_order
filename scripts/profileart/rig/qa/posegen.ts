// pose generator for the CPU renderer (qa/cpurender.mjs): the REAL stage maths (rig gait + emotes + the dance bone layer as Avatar.setBoneAdd applies it) sampled to a pose-list json
//   node posegen.js <kind> <animal> <out.json> [n=6] [t0] [t1]     kind = dance:<sway|step|bounce|wave|spin|pop> | emote:<nod|shake|wave|bounce> | walk:<speed> | idle
// bundle + run with qa/posegen.sh
import { writeFileSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Locomotion } from '@/lib/animal3d-rig/locomotion';
import { BONE_NAMES, dimsFromRest, type V3 } from '@/lib/animal3d-rig/skeleton';
import { danceBonesAt } from '@/lib/chatstage/boneDance';
import { SONG, type Dance } from '@/lib/chatstage/song';
// @ts-expect-error plain node script
import { jointsOf } from '../skeleton.mjs';
const [kind, animal, out, nArg = '6', t0Arg, t1Arg] = process.argv.slice(2); const n = +nArg;
const fits = JSON.parse(readFileSync(process.env.RIG_FITS as string, 'utf8')); const fit = fits[animal];
const { J, tips } = jointsOf(fit) as { J: Record<string, V3>; tips: Record<string, V3> };
const rest: Record<string, V3> = { ...J, footLtip: tips.footL }; const dims = dimsFromRest(rest, { armSwing: 1, armCouple: 0, tail: 1, ear: 1, hem: 1, ...(fit.gait ?? {}) });
const poseOf = (q: Float32Array, hips: V3, add?: Record<string, V3>) => {
  const o: Record<string, number[]> = {}; const qq = new THREE.Quaternion(), qa = new THREE.Quaternion(), e = new THREE.Euler();
  BONE_NAMES.forEach((b, i) => { qq.fromArray(q, i * 4); const ad = add?.[b]; if (ad) { qa.setFromEuler(e.set(ad[0], ad[1], ad[2], 'XYZ')); qq.premultiply(qa); } o[b] = [qq.x, qq.y, qq.z, qq.w]; });
  (o as Record<string, unknown>).__hips = hips; return o;
};
const frames: [string, Record<string, unknown>][] = []; const [k, arg] = kind.split(':'); const loco = new Locomotion(dims);
if (k === 'dance') { const beat = 60 / 112; const t0 = t0Arg ? +t0Arg : SONG.leadIn + beat * 0.5, t1 = t1Arg ? +t1Arg : t0 + beat * 8;
  for (let i = 0; i < n; i++) { const t = t0 + ((t1 - t0) * i) / n; loco.update(0.05); const p = loco.update(0.0); frames.push([`${arg} ${t.toFixed(2)}`, poseOf(p.q, p.hips, danceBonesAt(arg as Dance, t, { beat }, 0.9, false, 1, animal) as Record<string, V3>)]); } }
else if (k === 'emote') { const D = { nod: 0.7, shake: 0.9, wave: 1.6, bounce: 0.6 }[arg as 'nod']; loco.update(0.05); loco.triggerEmote(arg as never); let tt = 0; const dt = 1 / 60; const want = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * D);
  let wi = 0; while (wi < want.length) { const p = loco.update(dt); tt += dt; if (tt >= want[wi]) { frames.push([`${arg} ${tt.toFixed(2)}`, poseOf(p.q, p.hips)]); wi++; } } }
else if (k === 'walk' || k === 'run') { const v = arg ? +arg : k === 'run' ? 2.8 : 1.0; loco.setMoveSpeed(v); for (let i = 0; i < 240; i++) loco.update(1 / 60); const per = 1 / Math.max(0.5, loco.lastF); const dt = per / n; for (let i = 0; i < n; i++) { for (let s = 0; s < 6; s++) loco.update(dt / 6); const p = loco.lastPose!; frames.push([`${k} ${v} ${i}`, poseOf(p.q, p.hips)]); } }
else { loco.update(0.05); const p = loco.update(0.01); frames.push(['idle', poseOf(p.q, p.hips)]); }
writeFileSync(out, JSON.stringify(frames));
