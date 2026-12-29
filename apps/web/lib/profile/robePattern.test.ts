import { describe, expect, it } from 'vitest';
import { tintsOf } from './recolourAnimal';
import { applyRobe, hemBlend, HEM, ROBE_IDS, robeHem, robeTintAt } from './robePattern';

describe('robe patterns', () => {
  const combos = (['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const).flatMap((a) => (['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const).map((c) => [a, c] as const));
  it('classic is the unchanged palette (same array), nothing but robe / trim moves for the others, every tint stays a valid OKLCH', () => {
    for (const [a, c] of combos) {
      const base = tintsOf(a, c); expect(tintsOf(a, c, 'classic')).toEqual(base); expect(applyRobe(base, 'classic')).toBe(base);
      for (const r of ROBE_IDS) {
        const t = tintsOf(a, c, r);
        for (let k = 0; k < base.length; k++) { if (k === 1 || (k === 2 && r === 'whitish')) continue; expect(t[k]).toEqual(base[k]); }
        for (const x of t) if (x) { expect(x.L).toBeGreaterThan(0); expect(x.L).toBeLessThanOrEqual(1); expect(x.C).toBeGreaterThanOrEqual(0); expect(x.C).toBeLessThan(0.2); }
      }
    }
  });
  it('whitish: the coat is near white with only a faint tint, the trim carries the colour; ombre: white top, hem = the classic coat', () => {
    for (const [a, c] of combos) {
      const base = tintsOf(a, c), w = tintsOf(a, c, 'whitish'), o = tintsOf(a, c, 'ombre');
      expect(w[1]!.L).toBeGreaterThan(0.94); expect(w[1]!.C).toBeLessThan(0.03); expect(w[2]!.C).toBeGreaterThanOrEqual(base[2]!.C);
      expect(o[1]).toEqual(w[1]); expect(o[2]).toEqual(base[2]); expect(robeHem(base, 'ombre')).toEqual(base[1]); expect(robeHem(base, 'whitish')).toBeNull(); expect(robeHem(base, 'classic')).toBeNull();
    }
  });
  it('hem blend (CPU twin of the shader smoothstep): 0 at / below y0, 1 at / above y1, monotonic; the ends are exactly the hem / top tint', () => {
    expect(hemBlend(0)).toBe(0); expect(hemBlend(HEM.y0)).toBe(0); expect(hemBlend(HEM.y1)).toBe(1); expect(hemBlend(1)).toBe(1);
    let prev = -1; for (let y = 0; y <= 1; y += 0.02) { const v = hemBlend(y); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
    const top = { L: 0.955, C: 0.02, h: 10 }, hem = { L: 0.75, C: 0.13, h: 10 };
    expect(robeTintAt(top, hem, 0)).toEqual(hem); expect(robeTintAt(top, hem, 1)).toEqual(top); expect(robeTintAt(top, hem, 0.35).L).toBeCloseTo(0.8525, 4);
  });
});
