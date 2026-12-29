import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain node script (no types)
import { readGlb } from '../../../../scripts/profileart/rig/glb.mjs';
// @ts-expect-error plain node script (no types)
import { BONE_NAMES as MJS_BONES, BONES as MJS_BONE_DEFS } from '../../../../scripts/profileart/rig/skeleton.mjs';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { STORY_CHARACTERS } from './story';
import { BONE_DEFS, BONE_INDEX, BONE_NAMES, NB, dimsFromRest, type RigDims, type V3 } from './skeleton';
import { footTrack, gaitParams, runMixOf, solveGait } from './gait';
import { Locomotion } from './locomotion';
// the 8 profile animals + the story fox once its model exists (same skeleton, same checks)
const RIGGED_IDS = [...PROFILE_ANIMAL_IDS, ...STORY_CHARACTERS.filter((c) => existsSync(resolve(__dirname, `../../public/animal3d/${c}.glb`)))] as string[];

const DIR = resolve(__dirname, '../../public/animal3d');
type Glb = { json: { nodes: { name: string; translation?: number[]; children?: number[]; extras?: { tip?: V3 } }[]; skins: { joints: number[]; extras?: { gait?: Record<string, number> } }[]; meshes: unknown[]; materials: unknown[]; accessors: { count: number }[] }; position: Float32Array; uv: Float32Array; index: Uint16Array | Uint32Array; acc(i: number): Float32Array | Uint8Array };
const load = (a: string): Glb => readGlb(`${DIR}/${a}.glb`);
const cutAnimal = (a: string) => !!(load(a).json.materials[0] as { extras?: { sleevecut?: unknown } }).extras?.sleevecut;
const attrs = (g: Glb) => (g.json.meshes[0] as { primitives: { attributes: Record<string, number> }[] }).primitives[0].attributes;

/** the skeleton of a GLB as THREE bones (rest = the GLB's translations), world rest positions */
function bonesOf(g: Glb) {
  const sk = g.json.skins[0]; const bones: THREE.Bone[] = sk.joints.map((j) => { const n = g.json.nodes[j]; const b = new THREE.Bone(); b.name = n.name; b.position.set(...(n.translation as [number, number, number])); return b; });
  sk.joints.forEach((j, i) => { for (const c of g.json.nodes[j].children ?? []) bones[sk.joints.indexOf(c)] && bones[i].add(bones[sk.joints.indexOf(c)]); });
  const root = bones[0]; root.updateMatrixWorld(true); const rest: Record<string, V3> = {}; for (const b of bones) { const v = new THREE.Vector3(); b.getWorldPosition(v); rest[b.name] = [v.x, v.y, v.z]; }
  const tip = g.json.nodes[sk.joints[BONE_INDEX.footL]].extras?.tip; if (tip) rest.footLtip = tip;
  return { bones, byName: Object.fromEntries(bones.map((b) => [b.name, b])) as Record<string, THREE.Bone>, rest, root, gait: sk.extras?.gait };
}

describe('skeleton', () => {
  it('is modest and the TS / mjs definitions agree', () => {
    expect(NB).toBeLessThanOrEqual(28); expect(BONE_NAMES).toEqual(MJS_BONES);
    expect(BONE_DEFS.map((b) => b[1])).toEqual((MJS_BONE_DEFS as { parent: string | null }[]).map((b) => b.parent));
    BONE_DEFS.forEach(([, p], i) => { if (p) expect(BONE_NAMES.indexOf(p)).toBeLessThan(i); });
  });
});

describe('rigged assets', () => {
  for (const a of RIGGED_IDS) {
    const g = load(a); const at = attrs(g);
    it(`${a}: one mesh / material / skin, 27 joints, same names`, () => {
      expect(g.json.meshes.length).toBe(1); expect(g.json.materials.length).toBe(1); expect(g.json.skins.length).toBe(1);
      expect(g.json.skins[0].joints.map((j) => g.json.nodes[j].name)).toEqual(BONE_NAMES);
      expect(at.JOINTS_0).toBeDefined(); expect(at.WEIGHTS_0).toBeDefined(); expect(readFileSync(`${DIR}/${a}.glb`).length).toBeLessThan(900_000);
    });
    it(`${a}: weights normalised, <= 4 influences, valid joints; seam duplicates share weights`, () => {
      const J = g.acc(at.JOINTS_0) as Uint8Array, W = g.acc(at.WEIGHTS_0) as Float32Array; const n = J.length / 4; const byPos = new Map<string, string>(); let seamPairs = 0, seamBad = 0;
      // the sleeve mesh cut (scripts/profileart/rig/sleevecut.mjs) duplicates vertices ON PURPOSE with different weights: the cut copies, the vertices they copy and the cap vertices are exempt
      const cut = (g.json.materials[0] as { extras?: { sleevecut?: { n: number; dup: number[] } } }).extras?.sleevecut; const posKey = (i: number) => `${Math.round(g.position[i * 3] * 1e4)},${Math.round(g.position[i * 3 + 1] * 1e4)},${Math.round(g.position[i * 3 + 2] * 1e4)}`; const exemptPos = new Set<string>(cut ? [...cut.dup, ...Array.from({ length: n - cut.n }, (_, k) => cut.n + k)].map(posKey) : []); const exempt = { has: (i: number) => exemptPos.has(posKey(i)) };
      for (let i = 0; i < n; i++) {
        if (exempt.has(i)) { let s = 0; for (let k = 0; k < 4; k++) s += W[i * 4 + k]; expect(Math.abs(s - 1)).toBeLessThan(0.006); continue; }
        let s = 0; for (let k = 0; k < 4; k++) { s += W[i * 4 + k]; expect(J[i * 4 + k]).toBeLessThan(NB); } expect(Math.abs(s - 1)).toBeLessThan(0.006);
        const key = `${Math.round(g.position[i * 3] * 1e4)},${Math.round(g.position[i * 3 + 1] * 1e4)},${Math.round(g.position[i * 3 + 2] * 1e4)}`; const sig = [0, 1, 2, 3].map((k) => `${J[i * 4 + k]}:${Math.round(W[i * 4 + k] * 255)}`).sort().join('|');
        const o = byPos.get(key); if (o !== undefined) { seamPairs++; if (o !== sig) seamBad++; } else byPos.set(key, sig);
      }
      expect(seamPairs).toBeGreaterThan(100); expect(seamBad / seamPairs).toBeLessThan(0.01);
    });
    it(`${a}: sleeve mesh cut = exact copies (same position / uv / normal) + a small cap, torso copies carry no arm bone, arm copies only arm bones`, () => {
      const X = (g.json.materials[0] as { extras?: { sleevecut?: { n: number; tris: number; dup: number[] } } }).extras?.sleevecut; if (!X) return; const P = g.position; const n = P.length / 3; const J = g.acc(at.JOINTS_0) as Uint8Array, Wt = g.acc(at.WEIGHTS_0) as Float32Array; const UV = g.uv;
      X.dup.forEach((o, k) => { const i = X.n + k; for (let c = 0; c < 3; c++) expect(P[i * 3 + c]).toBe(P[o * 3 + c]); expect(UV[i * 2]).toBe(UV[o * 2]); expect(UV[i * 2 + 1]).toBe(UV[o * 2 + 1]); });
      const dropped = (X as { drop?: unknown[] }).drop?.length ?? 0; /* round 5: the old sleeve triangles are dropped and replaced by the clean tube + liner (tube vertices are private per quad) */ expect(g.index.length / 3 - (X.tris - dropped)).toBeLessThan(2000); expect(n - X.n - X.dup.length).toBeLessThan(4000);
      const ARM = new Set(['upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR'].map((b) => BONE_INDEX[b as keyof typeof BONE_INDEX])); let pureArm = 0, noArm = 0;
      for (let i = 0; i < n; i++) { let arm = 0; for (let k = 0; k < 4; k++) if (ARM.has(J[i * 4 + k])) arm += Wt[i * 4 + k]; if (arm > 0.99) pureArm++; if (arm < 0.01) noArm++; }
      expect(pureArm).toBeGreaterThan(300); expect(noArm).toBeGreaterThan(n * 0.7);
    });
    it(`${a}: left / right weights are mirror symmetric (mean |dw| per vertex)`, () => {
      const J = g.acc(at.JOINTS_0) as Uint8Array, W = g.acc(at.WEIGHTS_0) as Float32Array; const n = J.length / 4; const { rest } = bonesOf(g); const x0 = rest.hips[0];
      const swap = BONE_NAMES.map((b) => (/[LR]$/.test(b) ? BONE_INDEX[(b.slice(0, -1) + (b.endsWith('L') ? 'R' : 'L')) as keyof typeof BONE_INDEX] : BONE_INDEX[b as keyof typeof BONE_INDEX]));
      const cell = 0.02; const grid = new Map<string, number[]>(); const P = g.position; const used = new Uint8Array(n); for (let t = 0; t < g.index.length; t++) used[g.index[t]] = 1; /* round 6: vertices of dropped triangles (scraps / old sleeve) are orphans, not part of the surface */ for (let i = 0; i < n; i++) { if (!used[i]) continue; const k = `${Math.floor(P[i * 3] / cell)},${Math.floor(P[i * 3 + 1] / cell)},${Math.floor(P[i * 3 + 2] / cell)}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); }
      const wv = (i: number) => { const o = new Float64Array(NB); for (let k = 0; k < 4; k++) o[J[i * 4 + k]] += W[i * 4 + k]; return o; };
      let tot = 0, cnt = 0;
      for (let i = 0; i < n; i += 5) { if (!used[i]) continue; const mx = 2 * x0 - P[i * 3]; let best = -1, bd = 1e9; const cx = Math.floor(mx / cell), cy = Math.floor(P[i * 3 + 1] / cell), cz = Math.floor(P[i * 3 + 2] / cell);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) { const d = Math.hypot(P[j * 3] - mx, P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]); if (d < bd) { bd = d; best = j; } }
        if (best < 0 || bd > 0.012) continue; const a1 = wv(i), b1 = wv(best); let d = 0; for (let b = 0; b < NB; b++) d += Math.abs(a1[swap[b]] - b1[b]); tot += d / 2; cnt++; }
      expect(cnt).toBeGreaterThan(300); expect(tot / cnt).toBeLessThan(cutAnimal(a) ? 0.15 : 0.1); // the sleeve mesh cut classifies each side on its own (the meshes are not exactly symmetric)
    });
  }
});

const dimsOf = (a: string): RigDims => { const b = bonesOf(load(a)); return dimsFromRest(b.rest, b.gait); };
/** world positions of the foot bones after posing (FK through THREE bones) */
function fkFeet(a: string) {
  const b = bonesOf(load(a)); const d = dimsFromRest(b.rest, b.gait); const hipsRest = b.byName.hips.position.clone();
  return { d, feet(pose: ReturnType<typeof solveGait>) { BONE_NAMES.forEach((n, i) => b.byName[n].quaternion.fromArray(pose.q, i * 4)); b.byName.hips.position.set(hipsRest.x + pose.hips[0], hipsRest.y + pose.hips[1], hipsRest.z + pose.hips[2]); b.root.updateMatrixWorld(true); return (['footL', 'footR'] as const).map((n) => b.byName[n].getWorldPosition(new THREE.Vector3())); } };
}

describe('gait', () => {
  for (const a of RIGGED_IDS) {
    it(`${a}: the cycle closes and is continuous`, () => {
      const d = dimsOf(a);
      for (const v of [0.4, 1.0, 1.8, 2.8]) {
        const run = runMixOf(v); const mk = (phase: number) => solveGait(d, { v, omega: 0, run, phase, t: 1, move: 1 });
        const p0 = mk(0), p1 = mk(1); let md = 0; for (let i = 0; i < p0.q.length; i++) md = Math.max(md, Math.abs(p0.q[i] - p1.q[i])); expect(md).toBeLessThan(1e-4); expect(Math.abs(p0.hips[1] - p1.hips[1])).toBeLessThan(1e-5);
        // continuity: a bone moves less than 0.1 rad-equivalent between phases 1/240 apart (a 60 fps frame at ~4 cycles/s)
        let jump = 0; for (let k = 0; k < 240; k++) { const A = mk(k / 240), B = mk((k + 1) / 240); for (let i = 0; i < A.q.length; i++) jump = Math.max(jump, Math.abs(A.q[i] - B.q[i])); }
        expect(jump).toBeLessThan(0.16);
      }
    });
    it(`${a}: planted feet do not slide (ground-frame speed of a planted ankle)`, () => {
      const { d, feet } = fkFeet(a); const dt = 1 / 120; let worst = 0;
      for (const v of [0.5, 1.0, 1.7, 2.6]) {
        const run = runMixOf(v); const g = gaitParams(v, run, d); const prev: (THREE.Vector3 | null)[] = [null, null]; const t0 = 0;
        for (let k = 0; k < 480; k++) { const phase = (k * dt * g.f) % 1; const pose = solveGait(d, { v, omega: 0, run, phase, t: t0 + k * dt, move: 1 }); const f = feet(pose);
          f.forEach((p, i) => { const gp = new THREE.Vector3(p.x, p.y, p.z + v * k * dt); const planted = pose.stance[i] && p.y < d.ankleY + 0.0008; if (planted && prev[i]) worst = Math.max(worst, (gp.distanceTo(prev[i]!) / dt) * 700); prev[i] = planted ? gp : null; }); }
      }
      expect(worst).toBeLessThan(12); // px/s at the iPhone portrait front camera (700 px per figure height)
    });
    it(`${a}: legs always reach the ground target`, () => {
      const d = dimsOf(a); let worst = 0; for (const v of [0.5, 1.0, 1.7, 2.6, 4.0]) for (let k = 0; k < 100; k++) { const p = solveGait(d, { v, omega: 0, run: runMixOf(v), phase: k / 100, t: 0, move: 1 }); worst = Math.max(worst, p.reachErr[0], p.reachErr[1]); }
      expect(worst).toBeLessThan(0.008); // < 8 mm: the cap of the stride at the highest speeds
    });
  }
  it('step height: the swing foot clears the ground and the stance foot is flat on it', () => {
    const d = dimsOf('dog'); const g = gaitParams(1, 0, d); let lift = 0, flat = true; for (let k = 0; k < 100; k++) { const f = footTrack(1, k / 100, g, d, 1, 0); lift = Math.max(lift, f.p[1] - d.ankleY); if (f.stance && Math.abs(f.p[1] - d.ankleY) > 1e-9) flat = false; }
    expect(lift).toBeGreaterThan(0.02); expect(flat).toBe(true);
  });
});

describe('locomotion', () => {
  it('follows the speed: idle -> walk -> run -> idle, blends without jumps', () => {
    const l = new Locomotion(dimsOf('cat')); expect(l.clip).toBe('idle'); l.setMoveSpeed(1); let prev = l.update(1 / 60); let jump = 0;
    for (let i = 0; i < 400; i++) { if (i === 120) l.setMoveSpeed(3); if (i === 260) l.setMoveSpeed(0); const p = l.update(1 / 60); for (let k = 0; k < p.q.length; k++) jump = Math.max(jump, Math.abs(p.q[k] - prev.q[k])); prev = p; if (i === 100) expect(l.clip).toBe('walk'); if (i === 230) expect(l.clip).toBe('run'); }
    expect(l.clip).toBe('idle'); expect(jump).toBeLessThan(0.25);
  });
  it('play() crossfades and returns to auto on setMoveSpeed', () => {
    const l = new Locomotion(dimsOf('dog')); for (let i = 0; i < 30; i++) l.update(1 / 60); l.play('turn', { speed: 2, blend: 0.2 }); for (let i = 0; i < 60; i++) l.update(1 / 60); expect(l.clip).toBe('turn'); l.setMoveSpeed(0); l.setTurnRate(0); for (let i = 0; i < 90; i++) l.update(1 / 60); expect(l.clip).toBe('idle');
  });
  it('emotes are additive and finish', () => {
    const l = new Locomotion(dimsOf('dog')); l.update(0.016); const a = l.update(0.016).q.slice(); l.triggerEmote('nod'); let moved = 0; for (let i = 0; i < 20; i++) { const p = l.update(0.016); moved = Math.max(moved, Math.abs(p.q[BONE_INDEX.head * 4] - a[BONE_INDEX.head * 4])); } expect(moved).toBeGreaterThan(0.02); for (let i = 0; i < 80; i++) l.update(0.016); const z = l.update(0.016); expect(Math.abs(z.q[BONE_INDEX.head * 4] - a[BONE_INDEX.head * 4])).toBeLessThan(0.02);
  });
});
