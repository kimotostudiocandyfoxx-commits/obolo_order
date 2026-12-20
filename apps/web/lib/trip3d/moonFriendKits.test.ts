import * as THREE from 'three';
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOON_BODY_URL, MOON_FLOAT, SPARKS, floatBodyGeometry, moonNeckShift, moonPose, sparkGeometry } from '@/lib/trip3d/moonFriendKits';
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
  it('floats: no part of the body goes under its feet height', () => {
    const b = floatBodyGeometry();
    b.computeBoundingBox();
    expect(b.boundingBox!.min.y).toBeGreaterThanOrEqual(MOON_FLOAT.feet - 0.03);
    expect(MOON_FLOAT.hover).toBeGreaterThan(0);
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
    expect(Math.hypot(s.dx, s.dy, s.dz)).toBeLessThan(0.03);
    expect(moonNeckShift({ bob: 0, roll: 0, pitch: 0, yaw: 0 })).toEqual({ dx: 0, dy: 0, dz: 0 });
  });

  it('the modelled body glb: 700-1000 triangles, small file, neck at the head anchor, one fixed floating pose', () => {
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
    // the collar top sits at the neck anchor (the head's chin covers it), the body hangs below, lowest point above the ground: floating
    expect(a.max[1]).toBeGreaterThan(MOON_FLOAT.neck);
    expect(a.max[1]).toBeLessThan(MOON_FLOAT.neck + 0.05);
    expect(a.min[1]).toBeGreaterThanOrEqual(MOON_FLOAT.feet - 0.005);
    expect(a.max[1] - a.min[1]).toBeGreaterThan(0.24);
    // centred on the neck axis
    expect(Math.abs(a.min[0] + a.max[0])).toBeLessThan(0.02);
    expect(Math.abs(a.min[2] + a.max[2])).toBeLessThan(0.03);
    expect(j.images.length).toBe(1);
  });
  // draw calls for 12 / 30 friends are measured in a real renderer (lab page: window.__moonFriends.stats()); the kit needs a canvas, so not here
  it('the neck anchor stays where the Jupiter head is delegated (neck 0.325)', () => {
    expect(MOON_FLOAT.neck).toBe(0.325);
  });
});
