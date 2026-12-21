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

import { carOpacity, CAR_MAX_JUMP, CAR_NEAR, CAR_SLOP, CAR_W, carScale, carX, dragPos, nearestIdx, settleIdx, tapIdx } from './stripSel';
describe('keyboard carousel: centre = chosen, swipe, snap', () => {
  it('nearest to the centre, clamped at both ends', () => {
    expect(nearestIdx(2.4, 5)).toBe(2);
    expect(nearestIdx(2.6, 5)).toBe(3);
    expect(nearestIdx(-0.7, 5)).toBe(0);
    expect(nearestIdx(9, 5)).toBe(4);
  });
  it('a slow release snaps to the nearest, a flick carries on, never past the ends or more than a few places', () => {
    expect(settleIdx(2.3, 0, 10)).toBe(2);
    expect(settleIdx(2.3, 1, 10)).toBe(2);
    expect(settleIdx(2.3, 12, 10)).toBe(4); // a flick towards higher
    expect(settleIdx(2.3, -12, 10)).toBe(1);
    expect(settleIdx(2.3, 500, 10)).toBe(Math.round(2.3 + CAR_MAX_JUMP));
    expect(settleIdx(3.8, 40, 5)).toBe(4);
    expect(settleIdx(0.2, -40, 5)).toBe(0);
  });
  it('dragging left (negative dx) brings the later stickers to the centre; the ends clamp', () => {
    expect(dragPos(1, -CAR_NEAR, 5)).toBeCloseTo(2);
    expect(dragPos(1, CAR_NEAR * 3, 5)).toBe(0);
    expect(dragPos(3, -CAR_NEAR * 3, 5)).toBe(4);
  });
  it('a tap on a side sticker picks it; a tap on the centre picks the centre', () => {
    expect(tapIdx(2, 0, 5)).toBe(2);
    expect(tapIdx(2, carX(1) + 3, 5)).toBe(3);
    expect(tapIdx(2, carX(-1) - 3, 5)).toBe(1);
    expect(tapIdx(0, carX(-1), 5)).toBe(0);
  });
  it('geometry: the centre is big, a neighbour is half visible in the window, tap slop is small', () => {
    expect(carScale(0)).toBeCloseTo(1.34);
    expect(carScale(1)).toBeCloseTo(0.92);
    expect(carScale(2)).toBeCloseTo(0.72);
    expect(carScale(3)).toBeCloseTo(0.72);
    expect(carScale(1.5)).toBeLessThan(0.92);
    expect(carOpacity(0)).toBe(1);
    expect(carOpacity(2)).toBeCloseTo(0.6);
    expect(carX(1)).toBe(CAR_NEAR);
    // five fit the window: 2 small, the centre, 2 small; the third one out is cut
    expect(carX(2) + 16).toBeLessThanOrEqual(CAR_W / 2);
    expect(carX(-2) - 16).toBeGreaterThanOrEqual(-CAR_W / 2);
    expect(carX(3) - 14).toBeGreaterThanOrEqual(CAR_W / 2 - 14);
    expect(carX(2) - carX(1)).toBeGreaterThan(20); // the outer pair does not sit on the inner pair
    expect(CAR_SLOP).toBeLessThan(12);
  });
});

describe('carousel scale', () => {
  it('a scaled window drags and taps in its own pixels', () => {
    expect(dragPos(1, -CAR_NEAR * 0.8, 5, 0.8)).toBeCloseTo(2);
    expect(tapIdx(2, carX(1) * 0.8, 5, 0.8)).toBe(3);
  });
});
