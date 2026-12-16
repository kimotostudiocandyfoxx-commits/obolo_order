import { describe, expect, it } from 'vitest';
import { dropsStep, ringAlpha, ringRadius, waterY, type Drop, type Splash } from './sea';
import { ENERGY, POSES, pickRider, poseFor } from './rider';

describe('sea', () => {
  it('the surface is flat when motion is reduced and moves by a pixel or two otherwise', () => {
    expect(waterY(100, 50, 3, true)).toBe(100);
    for (let x = 0; x < 300; x += 7) expect(Math.abs(waterY(100, x, 2.3, false) - 100)).toBeLessThan(2);
  });
  it('a ring opens fast then slowly, and fades out', () => {
    const s: Splash = { x: 0, t0: 0, life: 2, power: 1 };
    expect(ringRadius(s, 0.5, 100)).toBeGreaterThan(ringRadius(s, 0, 100));
    expect(ringRadius(s, 2, 100) - ringRadius(s, 1.5, 100)).toBeLessThan(ringRadius(s, 0.5, 100) - ringRadius(s, 0, 100));
    expect(ringAlpha(s, 0)).toBeGreaterThan(ringAlpha(s, 1));
    expect(ringAlpha(s, 2)).toBe(0);
  });
  it('drops fall back to the surface and are gone', () => {
    const d: Drop[] = [{ x: 0, y: 99, vx: 10, vy: -200, r: 2.5 }];
    let landed = 0;
    for (let i = 0; i < 200 && d.length; i++) dropsStep(d, 1 / 60, 100, () => landed++);
    expect(d.length).toBe(0);
    expect(landed).toBe(1);
  });
});

describe('rider pick', () => {
  it('is stable per member and uses every pose somewhere', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) { const id = `m${i}`; expect(poseFor(id)).toBe(poseFor(id)); seen.add(poseFor(id)); }
    expect([...seen].sort()).toEqual([...POSES].sort());
    for (const p of POSES) expect(ENERGY[p]).toBeGreaterThan(0);
  });
  it('wave is the most common, and a member without the picked pose falls back to their wave', () => {
    const n = (p: string) => Array.from({ length: 800 }, (_, i) => poseFor(`u${i}`)).filter((x) => x === p).length;
    expect(n('wave')).toBeGreaterThan(n('lie'));
    const id = Array.from({ length: 50 }, (_, i) => `x${i}`).find((s) => poseFor(s) !== 'wave')!;
    const pk = pickRider(id, { wave: '/a/wave.webp' }, 4, 10);
    expect(pk.own).toBe('/a/wave.webp');
    expect(pk.pose).toBe('wave');
    expect(pickRider(id, 'javascript:alert(1)', 4, 10).own).toBeNull();
    expect(pickRider(id, undefined, 4, 10).design).toBeLessThan(10);
  });
});
