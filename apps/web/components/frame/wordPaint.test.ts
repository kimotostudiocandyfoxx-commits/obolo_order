import { describe, expect, it } from 'vitest';
import { FONT_SLICES } from './fontSlices.generated';

describe('font slices', () => {
  const has = (fam: string, cp: number) => FONT_SLICES[fam].some((s) => s.range.split(',').some((r) => { const [a, b] = r.replace('U+', '').split('-').map((x) => parseInt(x, 16)); return cp >= a && cp <= (b ?? a); }));
  it('both faces cover kana, Latin and the whole range of everyday and rare kanji', () => {
    for (const fam of ['kaisei', 'yusei']) {
      for (const ch of 'あいうえおカタカナABCabc012-!?ー。、') expect(has(fam, ch.codePointAt(0)!)).toBe(true);
      for (const ch of '木星畑轟薔薇鬱齟齬龍麒麟雫桜餃鯖飯') expect(has(fam, ch.codePointAt(0)!)).toBe(true);
    }
  });
  it('about 35 slices per face (small on-demand downloads)', () => {
    expect(FONT_SLICES.kaisei.length).toBeGreaterThan(30);
    expect(FONT_SLICES.yusei.length).toBeGreaterThan(30);
  });
});
