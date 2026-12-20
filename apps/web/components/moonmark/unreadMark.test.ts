import { describe, expect, it } from 'vitest';
import { COUNT_MAX, countGlyphs, countText, DEFAULT_VARIANT, markLabel, phaseLayout, UNREAD_VARIANTS, variantFrom, variantInfo } from './unreadMark';

describe('count formatting', () => {
  it('shows nothing for 0, negatives and NaN', () => {
    for (const n of [0, -3, NaN, Infinity]) expect(countGlyphs(n)).toEqual([]);
  });
  it('1..9 are one glyph, 10 and more are "9+"', () => {
    expect(countText(1)).toBe('1');
    expect(countText(9)).toBe('9');
    expect(countText(COUNT_MAX + 1)).toBe('9+');
    expect(countText(12)).toBe('9+');
    expect(countText(250)).toBe('9+');
    expect(countGlyphs(10)).toEqual(['9', '+']);
  });
  it('floors fractions', () => { expect(countText(3.9)).toBe('3'); expect(countText(0.4)).toBe(''); });
  it('labels', () => { expect(markLabel(3)).toContain('3'); expect(markLabel(40)).toContain('9'); });
});

describe('phase dabs (variant 4)', () => {
  it('one dab per message up to 3, no plus', () => {
    expect(phaseLayout(1)).toEqual({ dabs: 1, plus: [] });
    expect(phaseLayout(3)).toEqual({ dabs: 3, plus: [] });
  });
  it('above 3: three dabs and "+rest" (rest capped at 9)', () => {
    expect(phaseLayout(4)).toEqual({ dabs: 3, plus: ['+', '1'] });
    expect(phaseLayout(9)).toEqual({ dabs: 3, plus: ['+', '6'] });
    expect(phaseLayout(12)).toEqual({ dabs: 3, plus: ['+', '9'] });
    expect(phaseLayout(99)).toEqual({ dabs: 3, plus: ['+', '9'] });
  });
  it('none for 0', () => expect(phaseLayout(0)).toEqual({ dabs: 0, plus: [] }));
});

describe('variant registry', () => {
  it('has six distinct variants with ids 1..6 in order', () => {
    expect(UNREAD_VARIANTS.map((v) => v.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(UNREAD_VARIANTS.map((v) => v.key)).size).toBe(6);
    for (const v of UNREAD_VARIANTS) { expect(v.w).toBeGreaterThan(30); expect(v.h).toBeGreaterThan(20); expect(v.idle.dur).toBeGreaterThan(1); expect(variantInfo(v.id)).toBe(v); }
  });
  it('?unread parses 1..6 and falls back to the default', () => {
    expect(variantFrom('4')).toBe(4);
    expect(variantFrom(6)).toBe(6);
    for (const bad of [null, undefined, '', '0', '7', 'x', '2.5', '-1']) expect(variantFrom(bad)).toBe(DEFAULT_VARIANT);
  });
  it('the plaza anchors: only the phase row sits centred above the head', () => {
    expect(UNREAD_VARIANTS.filter((v) => v.anchor.cx === -0.5).map((v) => v.key)).toEqual(['phases']);
  });
});
