import { describe, expect, it } from 'vitest';
import { Euler, Quaternion, Vector3 } from 'three';
import { dimsFromRest, type V3 } from '@/lib/animal3d-rig/skeleton';
import { Lag, RIDE_DEFAULT, ridePose, legIK } from './ridePose';

// synthetic rest joints with the documented proportions (ANIMAL-RIG.md: hip y 0.34, knee 0.18, ankle 0.075)
const rest: Record<string, V3> = { hips: [0, 0.4, 0], upperLegL: [0.09, 0.34, 0], lowerLegL: [0.09, 0.18, 0], footL: [0.09, 0.075, 0] };
const dims = dimsFromRest(rest);
const motion = { t: 1.3, vel: [0, 0, 0] as V3, acc: [0, 0, 0] as V3, flap: 0.2, speed01: 0.3 };
const calm = { pitch: 0, roll: 0, bob: 0 };

describe('ridePose', () => {
  it('is finite and mirrors left / right when the mount is calm', () => {
    const p = ridePose(RIDE_DEFAULT, motion, calm);
    for (const e of Object.values(p.e)) for (const v of e!) expect(Number.isFinite(v)).toBe(true);
    for (const n of ['upperArm', 'foreArm', 'hand', 'hemF', 'hemB'] as const) { const L = p.e[(n + 'L') as 'hemFL']!, R = p.e[(n + 'R') as 'hemFR']!; expect(L[0]).toBeCloseTo(R[0], 6); expect(L[2]).toBeCloseTo(-R[2], 6); }
    expect(p.hips[1]).toBeLessThanOrEqual(0.01);
  });
  it('keeps the arms inside the skinning limit (the sleeves tear above ~0.5 rad forward swing)', () => {
    const p = ridePose(RIDE_DEFAULT, motion, { pitch: 0.35, roll: 0.3, bob: 0.5 });
    expect(Math.abs(p.e.upperArmL![0])).toBeLessThan(0.55); expect(Math.abs(p.e.foreArmL![0])).toBeLessThan(0.55);
  });
  it('the arm scale follows the model (the sheep clasps its hands)', () => {
    const a = ridePose({ ...RIDE_DEFAULT, armK: 0.15 }, motion, calm), b = ridePose(RIDE_DEFAULT, motion, calm);
    expect(Math.abs(a.e.upperArmL![0])).toBeLessThan(Math.abs(b.e.upperArmL![0]) * 0.2);
  });
  it('the mount motion moves the head and the hem (lag channels)', () => {
    const a = ridePose(RIDE_DEFAULT, motion, calm), b = ridePose(RIDE_DEFAULT, motion, { pitch: 0.2, roll: 0, bob: 0.3 });
    expect(b.e.head![0]).not.toBeCloseTo(a.e.head![0], 3); expect(b.e.hemBL![0]).not.toBeCloseTo(a.e.hemBL![0], 3);
  });
});

describe('legIK', () => {
  it('puts the ankle on a reachable target', () => {
    const hips = new Vector3(0, 0.4, 0); const Rp = new Quaternion().setFromEuler(new Euler(0, 0, 0.05));
    for (const side of [1, -1] as const) {
      const A = new Vector3(side * 0.12, 0.2, 0.15); const ik = legIK(dims, hips, Rp, side, A, new Vector3(0.3 * side, 0.6, 1), 0);
      const H = new Vector3(side * 0.09, -0.06, 0).applyQuaternion(Rp).add(hips); const qTh = Rp.clone().multiply(ik.upper); const K = H.clone().add(new Vector3(0, -dims.L1, 0).applyQuaternion(qTh));
      const qSh = qTh.clone().multiply(ik.lower); const ank = K.clone().add(new Vector3(0, -dims.L2, 0).applyQuaternion(qSh));
      expect(ik.reach).toBe(0); expect(ank.distanceTo(A)).toBeLessThan(2e-3);
      expect(K.z).toBeGreaterThan(H.z - 1e-6); // the knee points forward
    }
  });
  it('clamps an unreachable target instead of producing NaN', () => {
    const ik = legIK(dims, new Vector3(0, 0.4, 0), new Quaternion(), 1, new Vector3(0.09, -1, 2), new Vector3(0, 0.5, 1), 0);
    expect(ik.reach).toBeGreaterThan(0); for (const q of [ik.upper, ik.lower, ik.foot]) expect(Number.isFinite(q.x + q.y + q.z + q.w)).toBe(true);
  });
});

describe('Lag', () => {
  it('settles on a constant target without overshooting wildly', () => {
    const l = new Lag(); let max = 0; for (let i = 0; i < 300; i++) max = Math.max(max, l.step(1, 1 / 60)); expect(l.x).toBeCloseTo(1, 2); expect(max).toBeLessThan(1.3);
  });
});
