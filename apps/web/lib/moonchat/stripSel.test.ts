import { describe, expect, it } from 'vitest';
import { STRIP_H, STRIP_PAD, STRIP_RAISE, STRIP_REST_SCALE, STRIP_SEL_SCALE, STRIP_SEL_SLOT, STRIP_TAP, scrollToChosen, slotWidth } from './stripSel';

describe('keyboard sticker strip: the chosen one stands out', () => {
  it('chosen is 1.3x to 1.4x the others, every tap target is at least 44 px', () => {
    expect(STRIP_SEL_SCALE).toBeGreaterThanOrEqual(1.3);
    expect(STRIP_SEL_SCALE).toBeLessThanOrEqual(1.4);
    expect(STRIP_REST_SCALE).toBeLessThan(1);
    expect(slotWidth(false)).toBeGreaterThanOrEqual(44);
    expect(slotWidth(true)).toBeGreaterThan(slotWidth(false) * 1.3);
  });
  it('the strip is tall enough for the chosen slot, its lift and the padding (nothing is clipped)', () => {
    expect(STRIP_H).toBeGreaterThanOrEqual(STRIP_SEL_SLOT + STRIP_RAISE + STRIP_PAD * 2);
  });
  it('5 stickers fit a 360 px phone without scrolling', () => {
    const total = 4 * (STRIP_TAP + 8) + STRIP_SEL_SLOT + STRIP_PAD * 2;
    expect(total).toBeLessThanOrEqual(360 - 28);
  });
  it('scroll: the first needs none, the last of many comes into view, an inside one stays', () => {
    expect(scrollToChosen(0, 30, 300, 0)).toBe(0);
    const s = scrollToChosen(29, 30, 300, 0);
    expect(s).toBeGreaterThan(0);
    const left = STRIP_PAD + 29 * (STRIP_TAP + 8);
    expect(left + STRIP_SEL_SLOT).toBeLessThanOrEqual(s + 300);
    expect(scrollToChosen(2, 30, 300, 0)).toBe(0);
    expect(scrollToChosen(10, 30, 300, scrollToChosen(10, 30, 300, 0))).toBe(scrollToChosen(10, 30, 300, 0));
    expect(scrollToChosen(-1, 5, 300, 17)).toBe(17);
  });
  it('scrolling back left brings an earlier chosen one into view', () => {
    const s = scrollToChosen(1, 30, 300, 400);
    expect(s).toBeLessThan(400);
    expect(STRIP_PAD + (STRIP_TAP + 8)).toBeGreaterThanOrEqual(s);
  });
});
