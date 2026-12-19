import { describe, expect, it } from 'vitest';
import { SCREEN_CLASSES, SCREEN_SIZES, classify, fovFor, tallTreeFraming, tokensFor } from './screenClass';

describe('screen classes', () => {
  it('classifies the standard sizes', () => {
    expect(classify(360, 640)).toBe('phone-s');
    expect(classify(390, 844)).toBe('phone');
    expect(classify(844, 390)).toBe('phone-land');
    expect(classify(820, 1180)).toBe('tablet');
    expect(classify(1180, 820)).toBe('tablet-land');
    expect(classify(800, 800)).toBe('square');
    expect(classify(1024, 1024)).toBe('square');
    expect(classify(1440, 900)).toBe('desktop');
    expect(classify(1920, 1080)).toBe('tv');
    expect(classify(3840, 2160)).toBe('tv');
  });
  it('every class has a matrix size and every size classifies to its class', () => {
    for (const c of SCREEN_CLASSES) expect(SCREEN_SIZES.some((s) => s.cls === c)).toBe(true);
    for (const s of SCREEN_SIZES) expect(classify(s.w, s.h)).toBe(s.cls);
  });
  it('phone and iPad portrait keep their old scale (1, and min(1.8, short/390))', () => {
    expect(tokensFor(390, 844).uiScale).toBe(1);
    expect(tokensFor(844, 390).uiScale).toBe(1);
    expect(tokensFor(820, 1180).uiScale).toBeCloseTo(1.5, 5);
    expect(tokensFor(500, 900).uiScale).toBeCloseTo(500 / 390, 5);
  });
  it('tv is lean-back with big targets; touch classes have a thumb zone', () => {
    const tv = tokensFor(1920, 1080);
    expect(tv.leanBack).toBe(true);
    expect(tv.tapMin).toBeGreaterThanOrEqual(64);
    expect(tv.thumbZone).toBe(false);
    expect(tokensFor(390, 844).thumbZone).toBe(true);
    expect(tokensFor(390, 844).tapMin).toBeGreaterThanOrEqual(44);
  });
  it('the fov keeps the phone reference and opens a little for square / wide', () => {
    expect(fovFor(390 / 844)).toBe(38);
    expect(fovFor(1)).toBeGreaterThan(38);
    expect(fovFor(16 / 9)).toBe(45);
    expect(fovFor(1.0)).toBeLessThan(fovFor(16 / 9));
  });
});

describe('tall My Tree framing', () => {
  it('leaves the old tree and far views alone, pulls back near a giant', () => {
    expect(tallTreeFraming(9, 10, 0.46)).toEqual({ distK: 1, lift: 0 });
    expect(tallTreeFraming(20, 60, 0.46)).toEqual({ distK: 1, lift: 0 });
    const near = tallTreeFraming(20, 12, 0.46);
    expect(near.distK).toBeGreaterThan(1.2);
    expect(near.lift).toBeGreaterThan(1.5);
    expect(tallTreeFraming(20, 12, 1.78).distK).toBeLessThan(near.distK);
  });
});
