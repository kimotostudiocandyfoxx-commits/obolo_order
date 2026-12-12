import { describe, expect, it } from 'vitest';
import { groupShown, groupSpots, groupTiers } from './groupLayout';

const g = { tall: 500, feetAt: (dv: number) => 40 + dv * 900, skyRoom: 900, stageH: 420, narrow: true, wide: false };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${i}`);

describe('group layout by member count (client 2026-12-12)', () => {
  it('5–8 people: near, middle and sky, nobody in the stars', () => {
    for (const n of [4, 5, 6, 7]) {
      const t = groupTiers(n);
      expect(t.near + t.mid + t.far + t.sky).toBe(n);
      expect(groupSpots(ids(n), null, g).stars).toEqual([]);
    }
  });
  it('9–20 people: four tiers, the rest are stars', () => {
    expect(groupShown(11)).toBe(10);
    const r = groupSpots(ids(19), null, g);
    expect(r.stars.length).toBe(9);
    expect([...r.spots.values()].filter((s) => s.gone).length).toBe(9);
  });
  it('21+: about 7 on the stage, the rest as stars', () => {
    expect(groupShown(29)).toBe(7);
    expect(groupSpots(ids(29), null, g).stars.length).toBe(22);
  });
  it('the one speaking always stands in the near tier, even from the stars', () => {
    const r = groupSpots(ids(29), 'm27', g);
    expect(r.spots.get('m27')!.tier).toBe(0);
    expect(r.stars).not.toContain('m27');
  });
  it('depth: near is tallest and lowest, the far smaller and higher, the sky small and floating', () => {
    const r = groupSpots(ids(12), null, g);
    const t = (k: number) => [...r.spots.values()].filter((s) => s.tier === k);
    expect(Math.min(...t(0).map((s) => s.h))).toBeGreaterThan(Math.max(...t(1).map((s) => s.h)));
    expect(Math.min(...t(1).map((s) => s.h))).toBeGreaterThan(Math.max(...t(2).map((s) => s.h)));
    expect(Math.max(...t(0).map((s) => s.bottom))).toBeLessThan(Math.min(...t(2).map((s) => s.bottom)));
    expect(t(3).every((s) => s.fly)).toBe(true);
  });
  it('a wide screen shows a few more', () => {
    expect(groupShown(19, true)).toBeGreaterThan(groupShown(19, false));
  });
});
