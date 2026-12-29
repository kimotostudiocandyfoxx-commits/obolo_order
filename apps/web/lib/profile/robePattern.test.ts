import { describe, expect, it } from 'vitest';
import { hem3dOf, tints3dOf, tintsOf } from './recolourAnimal';
import { ROBE_CHROMA_GAIN, gainRobeTints, robeChromaGain, applyRobe, hemBlend, HEM, ROBE_IDS, robeHem, robeSpec, robeTintAt } from './robePattern';

describe('robe patterns', () => {
  const combos = (['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const).flatMap((a) => (['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const).map((c) => [a, c] as const));
  it('classic is the unchanged palette (same array), nothing but robe / trim moves for the others, every tint stays a valid OKLCH', () => {
    for (const [a, c] of combos) {
      const base = tintsOf(a, c); expect(tintsOf(a, c, 'classic')).toEqual(base); expect(applyRobe(base, 'classic')).toBe(base);
      for (const r of ROBE_IDS) {
        const t = tintsOf(a, c, r);
        for (let k = 0; k < base.length; k++) { if (k === 1 || (k === 2 && r !== 'classic' && r !== 'ombre') || (k === 3 && (r === 'deep' || r === 'midnight'))) continue; expect(t[k]).toEqual(base[k]); }
        for (const x of t) if (x) { expect(x.L).toBeGreaterThan(0); expect(x.L).toBeLessThanOrEqual(1); expect(x.C).toBeGreaterThanOrEqual(0); expect(x.C).toBeLessThan(0.2); }
        expect(t[1]!.h).toBeGreaterThanOrEqual(0); expect(t[1]!.h).toBeLessThan(360);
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
  it('deep / midnight: tuned per hue, same ids everywhere, in gamut, coat order is what the pattern says', () => {
    for (const [a, c] of combos) {
      const base = tintsOf(a, c), d = tintsOf(a, c, 'deep'), m = tintsOf(a, c, 'midnight');
      const dh = robeHem(base, 'deep')!, mh = robeHem(base, 'midnight')!;
      expect(dh.L).toBeLessThan(base[1]!.L); expect(d[1]!.L).toBeLessThan(0.9); expect(d[1]!.L - dh.L).toBeGreaterThan(0.08); expect(d[2]!.L).toBeGreaterThan(0.94); // deeper coat, deeper hem, cream trim
      expect(m[1]!.L).toBeLessThan(0.4); expect(mh.L).toBeLessThan(m[1]!.L); expect(m[2]!.L).toBeGreaterThan(0.78); expect(m[3]!.L).toBeGreaterThan(0.72); // dark coat, bright trim / cuffs
      expect(d[1]!.C).toBeLessThan(0.15); expect(dh.C).toBeLessThan(0.16); expect(m[1]!.C).toBeLessThan(0.07);
    }
  });
  it('deep / midnight avoid the muddy hues: dark yellow / orange keep almost no chroma, the deep yellow stays light (gold), blue is not over-saturated', () => {
    const t = (a: 'dog', c: 'tamago' | 'coral' | 'ruri' | 'wakaba', r: 'deep' | 'midnight') => tintsOf(a, c, r)[1]!;
    expect(t('dog', 'tamago', 'midnight').C).toBeLessThan(0.03); expect(t('dog', 'coral', 'midnight').C).toBeLessThan(0.035);
    expect(t('dog', 'tamago', 'deep').L).toBeGreaterThan(0.85); expect(t('dog', 'ruri', 'deep').C).toBeLessThan(0.12); expect(t('dog', 'wakaba', 'deep').h).toBeGreaterThan(120);
  });
  it('robeSpec is smooth over the hue circle (no jump across 360) and equals the anchor at an anchor hue', () => {
    for (const id of ['deep', 'midnight'] as const) { let prev = robeSpec(id, 0); for (let h = 1; h <= 360; h++) { const s = robeSpec(id, h % 360); expect(Math.abs(s.top.L - prev.top.L)).toBeLessThan(0.02); expect(Math.abs(s.top.C - prev.top.C)).toBeLessThan(0.01); prev = s; } }
    expect(robeSpec('deep', 91).top.L).toBeCloseTo(0.86, 6);
  });
});

describe('per-animal robe chroma gain (dog 1.3)', () => {
  const cols = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const;
  it('table: only the dog has a gain, 1.3; others 1', () => {
    expect(ROBE_CHROMA_GAIN).toEqual({ dog: 1.3 }); expect(robeChromaGain('dog')).toBe(1.3); expect(robeChromaGain('rabbit')).toBe(1);
  });
  it('dog: robe / trim / cuffs chroma x1.3 with L and h kept, all other regions untouched, for all 5 patterns x 8 colours; hem too', () => {
    for (const c of cols) for (const r of ROBE_IDS) {
      const base = tintsOf('dog', c, r), g = tints3dOf('dog', c, r);
      for (let k = 0; k < base.length; k++) {
        const b = base[k], t = g[k]; if (!b || !t) { expect(t).toEqual(b); continue; }
        if (k >= 1 && k <= 3) { expect(t.L).toBe(b.L); expect(t.h).toBe(b.h); expect(t.C).toBeCloseTo(b.C * 1.3, 12); } else expect(t).toEqual(b);
      }
      const hb = robeHem(tintsOf('dog', c), r), hg = hem3dOf('dog', c, r);
      if (hb) { expect(hg!.C).toBeCloseTo(hb.C * 1.3, 12); expect(hg!.L).toBe(hb.L); expect(hg!.h).toBe(hb.h); } else expect(hg).toBeNull();
    }
  });
  it('other animals are bit-identical to the 2D tints (same array when gain is 1)', () => {
    for (const a of ['cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] as const) for (const c of cols) for (const r of ROBE_IDS) {
      expect(tints3dOf(a, c, r)).toEqual(tintsOf(a, c, r)); const t = tintsOf(a, c, r); expect(gainRobeTints(a, t)).toBe(t); expect(hem3dOf(a, c, r)).toEqual(robeHem(tintsOf(a, c), r));
    }
  });
});
