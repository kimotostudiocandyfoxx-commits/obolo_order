import { describe, expect, it } from 'vitest';
import { JUPITER_K, PLUTO_K, bendDrop, bendDropAt, horizonOf, kFor, rayOnSphere, sphereRadius } from './sphereGround';
import { BEND, bendY } from '@/components/meadow/look';

describe('sphere ground', () => {
  it('the drop matches the shared shader helper bendY (same formula, same focus)', () => {
    BEND.uBend.value = 0.004; BEND.uFocus.value.set(3, -2);
    for (const [x, z] of [[3, -2], [10, 5], [-40, 22]]) expect(bendDropAt(x - 3, z + 2, 0.004)).toBeCloseTo(bendY(x, z), 9);
    expect(bendDrop(0, 0.01)).toBe(-0); expect(bendDrop(100, 0.01)).toBeCloseTo(-1, 9);
  });
  it('k scales with the hero height so the look is the same; Pluto has the Jupiter hero-relative curve and the oshi ring (52) drops as much relative to the library as Jupiter 25 does to its tree', () => {
    expect(kFor(2.9)).toBeCloseTo(JUPITER_K, 9); expect(kFor(2.2)).toBeGreaterThan(JUPITER_K); expect(kFor(2.2, 0.5)).toBeCloseTo((JUPITER_K * 2.9) / 2.2 / 2, 9);
    expect(PLUTO_K).toBeCloseTo(JUPITER_K * (9 / 18.3), 12); expect(-bendDropAt(52, 0, PLUTO_K) / 18.3).toBeCloseTo(-bendDropAt(25, 0, JUPITER_K) / 9, 1); expect(sphereRadius(PLUTO_K)).toBeCloseTo(169.4, 0);
  });
  it('the horizon: nearest-grazing distance sqrt(h/k), dip atan(2 sqrt(hk)); a higher eye sees further and the dip grows', () => {
    const a = horizonOf(17, PLUTO_K), b = horizonOf(30, PLUTO_K); expect(a.d).toBeCloseTo(Math.sqrt(17 / PLUTO_K), 9); expect(a.dip).toBeCloseTo(Math.atan(2 * Math.sqrt(17 * PLUTO_K)), 9);
    expect(b.d).toBeGreaterThan(a.d); expect(b.dip).toBeGreaterThan(a.dip); expect((a.dip * 180) / Math.PI).toBeGreaterThan(15); expect((a.dip * 180) / Math.PI).toBeLessThan(45);
    const h = 17, k = PLUTO_K, d = a.d; expect(Math.atan((h + k * d * d) / d)).toBeCloseTo(a.dip, 9); expect(Math.atan((h + k * (d + 20) ** 2) / (d + 20))).toBeGreaterThan(a.dip);
  });
  it('the limb reads as curved: the silhouette is lower at the sides of a wide view than in the middle by about sqrt(h k) tan^2(half fov)', () => {
    const h = 10, k = PLUTO_K; const lim = (lat: number) => { let best = 9; for (let d = 5; d < 120; d += 0.05) { const r2 = d * d + lat * lat; best = Math.min(best, Math.atan((h + k * r2) / d)); } return best; };
    const mid = lim(0), side = lim(Math.tan((18 * Math.PI) / 180) * Math.sqrt(h / k)); expect(side).toBeGreaterThan(mid); expect(((side - mid) * 180) / Math.PI).toBeGreaterThan(0.6);
  });
  it('a ray from the camera meets the curved ground FARTHER than the flat plane (the ground falls away); up-rays never do', () => {
    const o = { x: 0, y: 17, z: 27 }, v = { x: 0, y: -0.45, z: -0.893 }; const n = Math.hypot(v.y, v.z); v.y /= n; v.z /= n;
    const hit = rayOnSphere(o, v, { x: 0, z: 0 }, PLUTO_K)!; const flatT = -o.y / v.y; const flatZ = o.z + v.z * flatT; expect(hit).not.toBeNull(); expect(hit.z).toBeLessThan(flatZ);
    const y = o.y + v.y * ((hit.z - o.z) / v.z); expect(y).toBeCloseTo(bendDropAt(hit.x, hit.z, PLUTO_K), 2);
    expect(rayOnSphere(o, { x: 0, y: 0.2, z: -1 }, { x: 0, z: 0 }, PLUTO_K)).toBeNull(); expect(rayOnSphere(o, { x: 0, y: -0.01, z: -1 }, { x: 0, z: 0 }, PLUTO_K, 100)).toBeNull();
  });
});
