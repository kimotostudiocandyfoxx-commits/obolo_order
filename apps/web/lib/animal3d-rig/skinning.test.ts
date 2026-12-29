import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain node script (no types)
import { readGlb } from '../../../../scripts/profileart/rig/glb.mjs';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { STORY_CHARACTERS } from './story';
import { BONE_INDEX, BONE_NAMES, NB, dimsFromRest, type V3 } from './skeleton';
import { runMixOf, solveGait } from './gait';
import { blendPose } from './locomotion';
// the 8 profile animals + the story fox once its model exists (same skeleton, same checks)
const RIGGED_IDS = [...PROFILE_ANIMAL_IDS, ...STORY_CHARACTERS.filter((c) => existsSync(resolve(__dirname, `../../public/animal3d/${c}.glb`)))] as string[];

// CPU skinning of the real GLBs with the real gait: fold-over (flipped triangles) and edge stretch over a whole cycle = the "no tearing / candy wrapper" regression metric.
const DIR = new URL('../../public/animal3d', import.meta.url).pathname;
type G = { json: { nodes: { name: string; translation: number[]; children?: number[]; extras?: { tip?: V3 } }[]; skins: { joints: number[]; extras?: { gait?: Record<string, number> } }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] }; position: Float32Array; index: Uint16Array; acc(i: number): Float32Array };
export function skinRig(a: string) {
  const g: G = readGlb(`${DIR}/${a}.glb`); const sk = g.json.skins[0]; const bones = sk.joints.map((j) => { const b = new THREE.Bone(); b.name = g.json.nodes[j].name; b.position.set(...(g.json.nodes[j].translation as [number, number, number])); return b; });
  sk.joints.forEach((j, i) => { for (const c of g.json.nodes[j].children ?? []) bones[i].add(bones[sk.joints.indexOf(c)]); }); bones[0].updateMatrixWorld(true);
  const inv = bones.map((b) => b.matrixWorld.clone().invert()); const rest: Record<string, V3> = {}; for (const b of bones) { const v = new THREE.Vector3(); b.getWorldPosition(v); rest[b.name] = [v.x, v.y, v.z]; }
  const tip = g.json.nodes[sk.joints[BONE_INDEX.footL]].extras?.tip; if (tip) rest.footLtip = tip; const dims = dimsFromRest(rest, sk.extras?.gait);
  const at = g.json.meshes[0].primitives[0].attributes; const J = g.acc(at.JOINTS_0) as unknown as Uint8Array, W = g.acc(at.WEIGHTS_0); const n = g.position.length / 3; const hipsRest = bones[BONE_INDEX.hips].position.clone();
  const mats = bones.map(() => new THREE.Matrix4());
  const skin = (pose: { q: Float32Array; hips: V3 }) => { bones.forEach((b, i) => b.quaternion.fromArray(pose.q, i * 4)); bones[BONE_INDEX.hips].position.set(hipsRest.x + pose.hips[0], hipsRest.y + pose.hips[1], hipsRest.z + pose.hips[2]); bones[0].updateMatrixWorld(true); bones.forEach((b, i) => mats[i].multiplyMatrices(b.matrixWorld, inv[i]));
    const out = new Float32Array(n * 3); const v = new THREE.Vector3(), acc = new THREE.Vector3(); for (let i = 0; i < n; i++) { acc.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = W[i * 4 + k]; if (w <= 0) continue; v.set(g.position[i * 3], g.position[i * 3 + 1], g.position[i * 3 + 2]).applyMatrix4(mats[J[i * 4 + k]]); acc.addScaledVector(v, w); } out[i * 3] = acc.x; out[i * 3 + 1] = acc.y; out[i * 3 + 2] = acc.z; } return out; };
  return { dims, skin, position: g.position, index: g.index, n };
}
/** fraction of triangles (area-weighted counts ignored: plain count) whose face normal turned more than 100 deg from the rest normal, and the worst edge stretch */
export function foldMetrics(rig: ReturnType<typeof skinRig>, p: Float32Array) {
  const { position: P, index: I } = rig; let flipped = 0, tris = 0, maxStretch = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3(), t = new THREE.Vector3();
  for (let k = 0; k < I.length; k += 3) { const i0 = I[k], i1 = I[k + 1], i2 = I[k + 2]; a.fromArray(P, i0 * 3); b.fromArray(P, i1 * 3); c.fromArray(P, i2 * 3); n0.crossVectors(t.subVectors(b, a), new THREE.Vector3().subVectors(c, a)); const A0 = n0.length(); if (A0 < 1e-9) continue; n0.divideScalar(A0);
    a.fromArray(p, i0 * 3); b.fromArray(p, i1 * 3); c.fromArray(p, i2 * 3); n1.crossVectors(t.subVectors(b, a), new THREE.Vector3().subVectors(c, a)); const A1 = n1.length(); tris++; if (A1 < 1e-12 || n0.dot(n1.divideScalar(A1)) < -0.17) flipped++;
    for (const [x, y] of [[i0, i1], [i1, i2], [i2, i0]]) { const l0 = Math.hypot(P[x * 3] - P[y * 3], P[x * 3 + 1] - P[y * 3 + 1], P[x * 3 + 2] - P[y * 3 + 2]); if (l0 < 0.004) continue; const l1 = Math.hypot(p[x * 3] - p[y * 3], p[x * 3 + 1] - p[y * 3 + 1], p[x * 3 + 2] - p[y * 3 + 2]); maxStretch = Math.max(maxStretch, l1 / l0); } }
  return { flipped, tris, frac: flipped / tris, maxStretch };
}
export const CYCLE_POSES = (d: ReturnType<typeof skinRig>['dims'], v: number, steps = 24) => Array.from({ length: steps }, (_, k) => { const g = { v, omega: 0, phase: k / steps, t: 1, move: 1 }; let p = solveGait(d, { ...g, run: 0 }); const r = runMixOf(v); if (r > 0.002) p = blendPose(p, solveGait(d, { ...g, run: 1 }), r); return p; });

describe('skinning quality over a gait cycle (CPU skinning of the shipped GLBs)', () => {
  for (const a of RIGGED_IDS) {
    it(`${a}: few folded triangles (walk 1.0 / run 2.8)`, () => {
      const rig = skinRig(a); const rows: string[] = [];
      // the edge stretch is advisory only: short hidden edges between touching surfaces (paw / robe, left / right trouser) stretch a lot without being visible (ANIMAL-RIG.md)
      for (const v of [1.0, 2.8]) { let worstF = 0, worstS = 0; for (const pose of CYCLE_POSES(rig.dims, v)) { const m = foldMetrics(rig, rig.skin(pose)); worstF = Math.max(worstF, m.frac); worstS = Math.max(worstS, m.maxStretch); } rows.push(`v${v}: folded ${(worstF * 100).toFixed(2)}% stretch x${worstS.toFixed(2)}`); if (!process.env.RIG_VERBOSE) expect(worstF, `${a} v${v}`).toBeLessThan(v > 2 ? 0.04 : 0.018); }
      if (process.env.RIG_VERBOSE) console.log(a, rows.join(' | '));
    });
    it(`${a}: the bind pose skins to itself`, () => { const rig = skinRig(a); const id = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) id[i * 4 + 3] = 1; const p = rig.skin({ q: id, hips: [0, 0, 0] }); let d = 0; for (let i = 0; i < p.length; i++) d = Math.max(d, Math.abs(p[i] - rig.position[i])); expect(d).toBeLessThan(2e-5); });
  }
  it('names are in sync', () => { expect(BONE_NAMES.length).toBe(NB); });
});
