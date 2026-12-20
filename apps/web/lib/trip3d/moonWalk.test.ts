import * as THREE from 'three';
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WALK, WALK_HEIGHT_UNITS, createMoonHeroKit, createMoonWalkKits, walkNeckShift, walkPose, walkRigOf } from '@/lib/trip3d/moonWalk';
import { createFriendKits } from '@/lib/trip3d/friendKits';
import { MOON_FRIEND } from '@/lib/trip3d/moonFriendKits';

const glbJson = () => {
  const buf = readFileSync(new URL('../../public' + WALK.url, import.meta.url));
  return { size: buf.length, j: JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()) };
};

describe('moon walk kit', () => {
  it('has the same factory signature as the Jupiter and floating kits', () => {
    expect(createMoonWalkKits.length).toBe(createFriendKits.length);
    expect(createMoonHeroKit.length).toBe(1);
  });
  it('the standing body glb: <= 1200 triangles, small, origin at the feet, neck anchor under the collar top', () => {
    const { size, j } = glbJson();
    expect(size).toBeLessThan(500_000);
    const pr = j.meshes[0].primitives[0];
    expect(j.accessors[pr.indices].count / 3).toBeLessThanOrEqual(1200);
    const a = j.accessors[pr.attributes.POSITION];
    expect(Math.abs(a.min[1])).toBeLessThan(0.005);
    expect(a.max[1]).toBeCloseTo(MOON_FRIEND.bodyH, 2);
    expect(a.max[1] - WALK.neck).toBeGreaterThan(0.05);
    expect(a.max[1] - WALK.neck).toBeLessThan(0.1);
    expect(j.images.length).toBe(1);
  });
  it('the standing friend is taller than the floating one by the hover: same head, same body height', () => {
    expect(WALK.height).toBeCloseTo(MOON_FRIEND.height, 1);
    expect(WALK_HEIGHT_UNITS).toBeGreaterThan(1.2);
  });
  it('rig weights: legs below the hem, arms out at the sides, never both, left/right split without a tear', () => {
    const g = new THREE.BufferGeometry();
    // boot (left), boot (right), crotch (middle), sleeve (left), shoulder, collar
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.05, 0.03, 0, -0.05, 0.03, 0, 0, 0.12, 0, 0.19, 0.3, 0, 0.0, 0.42, 0, 0, 0.5, 0], 3));
    const w = walkRigOf(g);
    const at = (i: number) => Array.from(w.slice(i * 4, i * 4 + 4));
    expect(at(0)[0]).toBeCloseTo(1, 1); expect(at(0)[1]).toBeLessThan(0.15);
    expect(at(1)[1]).toBeCloseTo(1, 1); expect(at(1)[0]).toBeLessThan(0.15);
    const mid = at(2); expect(mid[0] + mid[1]).toBeGreaterThan(0.8); expect(mid[0] + mid[1]).toBeLessThan(1.2);
    expect(at(3)[2]).toBeCloseTo(1, 1);
    expect(at(4).reduce((s, v) => s + v, 0)).toBe(0);
    expect(at(5).reduce((s, v) => s + v, 0)).toBe(0);
  });
  it('the pose is small when idle and bigger when running; the neck shift mirrors it and stays modest', () => {
    const idle = walkPose(0, 0, 1, 1), walk = walkPose(1, 0, 1, 1), run = walkPose(1, 1, 1, 1);
    expect(Math.abs(idle.lean)).toBe(0);
    expect(run.lean).toBeGreaterThan(walk.lean);
    expect(run.lean).toBeLessThan(0.25);
    for (let ph = 0; ph < 6.3; ph += 0.3) {
      for (const [a, r] of [[0, 0], [1, 0], [1, 1]] as const) {
        const s = walkNeckShift(a, r, ph, 2);
        expect(Math.hypot(s.dx, s.dy, s.dz)).toBeLessThan(0.1);
        expect(Math.abs(s.yaw)).toBeLessThan(0.15);
      }
    }
    // standing, no lean: the neck is where the anchor says
    expect(Math.abs(walkNeckShift(0, 0, 0, 0).dy)).toBeLessThan(1e-9);
  });
});
