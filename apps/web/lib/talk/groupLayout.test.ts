import { describe, expect, it } from 'vitest';
import { GROUP_SCALE, groupShown, groupSpots } from './groupLayout';

const g = { tall: 500, feetAt: (dv: number) => 40 + dv * 900, skyRoom: 900, stageH: 420, narrow: true, wide: false };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${i}`);
const of = (n: number, rule: 'a' | 'b' = 'b', lead: string | null = null) => [...groupSpots(ids(n), lead, g, rule).spots.values()];

describe('group layout (client 2026-12-12: the speaker big in the centre, nobody of a size overlapping)', () => {
  it('rule B: the speaker in the centre, two small at the sides, the rest in the sky', () => {
    const s = of(5);
    expect(s.filter((x) => x.tier === 0)).toHaveLength(1);
    expect(s.filter((x) => x.tier === 1)).toHaveLength(2);
    expect(s.filter((x) => x.fly)).toHaveLength(2);
  });
  it('rule A: only the speaker on the floor', () => {
    const s = of(5, 'a');
    expect(s.filter((x) => !x.fly && !x.gone)).toHaveLength(1);
    expect(s.filter((x) => x.fly)).toHaveLength(4);
  });
  it('the speaker is clearly the biggest; the sides clearly smaller', () => {
    const s = of(8);
    const sp = s.find((x) => x.tier === 0)!;
    for (const o of s.filter((x) => x.tier !== 0)) expect(o.h).toBeLessThan(sp.h * 0.5);
    expect(GROUP_SCALE.side).toBeLessThan(GROUP_SCALE.speaker / 2);
  });
  it('the one speaking always stands in the centre, even from the stars', () => {
    const r = groupSpots(ids(29), 'm27', g);
    expect(r.spots.get('m27')!.tier).toBe(0);
    expect(r.stars).not.toContain('m27');
  });
  it('a big group: up to 9 in the sky, the rest as stars', () => {
    expect(groupShown(29)).toBe(12);
    expect(groupSpots(ids(29), null, g).stars).toHaveLength(17);
    expect(groupShown(29, true)).toBeGreaterThan(groupShown(29));
  });
  it('the sky: no two flyers of a similar size overlap, and higher ones are smaller', () => {
    const fl = of(11).filter((x) => x.fly);
    for (const a of fl)
      for (const b of fl) {
        if (a === b) continue;
        const close = Math.abs(a.x - b.x) < 0.12 && Math.abs(a.bottom - b.bottom) < Math.max(a.h, b.h) * 0.8;
        expect(close).toBe(false);
      }
    const byH = [...fl].sort((a, b) => a.bottom - b.bottom);
    expect(byH[0].h).toBeGreaterThan(byH[byH.length - 1].h);
  });
});
