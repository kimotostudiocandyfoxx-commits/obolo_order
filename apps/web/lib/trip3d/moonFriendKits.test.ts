import * as THREE from 'three';
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOON_CHIN, chinOf, MOON_BODY_URL, NECK_PATCH, NECK_PATCH_TRIS, MOON_FLOAT, MOON_FRIEND, MOON_FRIEND_HEIGHT_UNITS, MOON_HEAD_RATIO, SPARKS, floatBodyGeometry, moonNeckShift, moonPose, sparkGeometry } from '@/lib/trip3d/moonFriendKits';
import { createMoonFriendKits } from '@/lib/trip3d/moonFriendKits';
import { createFriendKits } from '@/lib/trip3d/friendKits';

const tris = (g: { index: { count: number } | null; attributes: { position: { count: number } } } | THREE.BufferGeometry) => ((g.index ? g.index.count : g.attributes.position.count) as number) / 3;

describe('moon friend kit', () => {
  it('has the same factory signature as the Jupiter kit (swappable with one line)', () => {
    expect(createMoonFriendKits.length).toBe(createFriendKits.length);
  });
  it('is cheap: the body under 500 triangles (Jupiter rider: 372), the sparks 2 per dab', () => {
    const b = floatBodyGeometry();
    expect(tris(b)).toBeLessThan(500);
    expect(tris(b)).toBeGreaterThan(150);
    expect(tris(sparkGeometry())).toBe(SPARKS.length * 2);
  });
  it('floats: the coded body stays above its feet height, the modelled one has hover above the ground', () => {
    const b = floatBodyGeometry();
    b.computeBoundingBox();
    expect(b.boundingBox!.min.y).toBeGreaterThanOrEqual(0.14 - 0.03);
    expect(MOON_FLOAT.hover + MOON_FLOAT.feet).toBeGreaterThan(0.15);
  });
  it('the pose is small and slow, and always the same for the same time', () => {
    for (let t = 0; t < 60; t += 0.37) {
      const p = moonPose(t, 1.3, 1);
      expect(Math.abs(p.bob)).toBeLessThan(0.035);
      expect(Math.abs(p.roll)).toBeLessThan(0.1);
      expect(Math.abs(p.pitch)).toBeLessThan(0.2);
      expect(moonPose(t, 1.3, 1)).toEqual(p);
    }
  });
  it('the head follows the lean only a little', () => {
    const s = moonNeckShift({ bob: 0, roll: 0.1, pitch: -0.1, yaw: 0 });
    expect(Math.hypot(s.dx, s.dy, s.dz)).toBeLessThan(0.045);
    expect(moonNeckShift({ bob: 0, roll: 0, pitch: 0, yaw: 0 })).toEqual({ dx: 0, dy: 0, dz: 0 });
  });

  it('the modelled body glb: <= 1000 triangles, small file, collar just above the neck anchor, one fixed floating pose', () => {
    const f = new URL('../../public' + MOON_BODY_URL, import.meta.url);
    expect(statSync(f).size).toBeLessThan(500_000);
    const buf = readFileSync(f);
    const jl = buf.readUInt32LE(12);
    const j = JSON.parse(buf.subarray(20, 20 + jl).toString());
    expect(j.meshes.length).toBe(1);
    expect(j.meshes[0].primitives.length).toBe(1);
    const pr = j.meshes[0].primitives[0];
    const n = j.accessors[pr.indices].count / 3;
    expect(n).toBeGreaterThanOrEqual(700);
    expect(n).toBeLessThanOrEqual(1000);
    const a = j.accessors[pr.attributes.POSITION];
    // the head's jaw sits INSIDE the collar: the rim is 0.05-0.1 above the neck anchor, and the neck patch reaches up past the anchor
    expect(a.max[1] - MOON_FLOAT.neck).toBeGreaterThan(0.05);
    expect(a.max[1] - MOON_FLOAT.neck).toBeLessThan(0.1);
    expect(NECK_PATCH.y + NECK_PATCH.h / 2).toBeGreaterThan(MOON_FLOAT.neck + 0.03);
    expect(NECK_PATCH.y + NECK_PATCH.h / 2).toBeLessThanOrEqual(a.max[1] + 0.05);
    expect(n + NECK_PATCH_TRIS).toBeLessThanOrEqual(1020);
    expect(a.min[1]).toBeGreaterThanOrEqual(MOON_FLOAT.feet - 0.005);
    expect(a.max[1] - a.min[1]).toBeCloseTo(MOON_FRIEND.bodyH, 2);
    expect(Math.abs(a.min[0] + a.max[0])).toBeLessThan(0.02);
    expect(Math.abs(a.min[2] + a.max[2])).toBeLessThan(0.03);
    expect(j.images.length).toBe(1);
  });
  it('the proportions match the reference: head : whole figure about 0.36 (measured 132 / 363), body 1.75 head heights', () => {
    expect(MOON_HEAD_RATIO).toBeGreaterThan(0.33);
    expect(MOON_HEAD_RATIO).toBeLessThan(0.4);
    expect(MOON_FRIEND.bodyH / MOON_FRIEND.headH).toBeCloseTo(1.75, 1);
    expect(MOON_FRIEND_HEIGHT_UNITS).toBeGreaterThan(1.2);
    expect(MOON_FRIEND.hitCy).toBeGreaterThan(MOON_FLOAT.hover);
  });
  // draw calls for 12 / 30 friends are measured in a real renderer (lab page: window.__moonFriends.stats()); the kit needs a canvas, so not here
  it('chinOf: the lowest point of the front-centre strip, not hair hanging at the sides', () => {
    const g = new THREE.BufferGeometry();
    // front chin at y 0.3, a braid hanging at the side down to y 0.05, a back point at y 0.0
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.3, 0.5, 0, 0.6, 0.5, 0.3, 0.05, 0.2, 0, 0, -0.5], 3));
    expect(chinOf(g)).toBeCloseTo(0.3, 5);
    expect(MOON_CHIN).toBeGreaterThan(0);
  });
});
