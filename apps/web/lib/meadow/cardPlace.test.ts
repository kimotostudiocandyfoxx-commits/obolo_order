import { describe, expect, it } from 'vitest';
import { hudBoxes, placeCard, titleBoxes, type Box } from './cardPlace';

const S = { w: 390, h: 844 };
const hero: Box = { x: 95, y: 500, w: 200, h: 200 };
const hit = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const ringHit = (p: ReturnType<typeof placeCard>, o: Box) => {
  const r = p.d / 2 + p.d * 0.09;
  const nx = Math.max(o.x, Math.min(p.cx, o.x + o.w)), ny = Math.max(o.y, Math.min(p.cy, o.y + o.h));
  return Math.hypot(p.cx - nx, p.cy - ny) < r;
};
const clear = (p: ReturnType<typeof placeCard>, obs: Box[]) => [...hudBoxes(S), ...obs].every((o) => !ringHit(p, o) && titleBoxes(p.cx, p.cy, p.d).every((b) => !hit(b, o)));

describe('placeCard', () => {
  it('free screen: the biggest card, upper-centre', () => {
    const p = placeCard(S, [hero]);
    expect(p.d).toBeGreaterThanOrEqual(Math.round(390 * 0.7));
    expect(p.cx).toBe(195);
    expect(p.collided).toBe(false);
    expect(clear(p, [hero])).toBe(true);
    expect(p.cy - p.d / 2).toBeGreaterThan(66);
  });
  it('never covers the hero, the HUD or a friend; moves or shrinks instead', () => {
    const friends: Box[] = [{ x: 150, y: 150, w: 90, h: 100 }, { x: 30, y: 300, w: 80, h: 90 }];
    const p = placeCard(S, [hero], friends);
    expect(clear(p, [hero])).toBe(true);
    // it dodges the friends or, if that would mean a small card, covers at most one of them at a big size
    expect(!p.collided || p.d >= 240).toBe(true);
    expect(p.d).toBeGreaterThanOrEqual(150);
  });
  it('stays inside the screen and keeps the thumb zone free (hero box stands for it)', () => {
    const p = placeCard(S, [hero, { x: 0, y: 620, w: 390, h: 224 }]);
    expect(p.cx - p.d / 2).toBeGreaterThanOrEqual(0);
    expect(p.cx + p.d / 2).toBeLessThanOrEqual(390);
    expect(p.cy + p.d / 2 + 40).toBeLessThanOrEqual(620);
  });
  it('a crowded screen flags a collision only when no spot at any size is free', () => {
    const wall: Box = { x: 0, y: 66, w: 390, h: 480 };
    expect(placeCard(S, [wall, hero]).collided).toBe(true);
    // soft friends: the card still lands (largest sensible), flagged
    const crowd: Box[] = [{ x: 0, y: 70, w: 390, h: 420 }];
    const p = placeCard(S, [hero], crowd);
    expect(p.collided).toBe(true);
    expect(clear(p, [hero])).toBe(true);
  });
  it('small phones still place a card', () => {
    const s = { w: 360, h: 640 };
    const p = placeCard(s, [{ x: 80, y: 380, w: 200, h: 180 }]);
    expect(p.d).toBeGreaterThan(100);
    expect(p.cy + p.d / 2).toBeLessThan(640);
  });
});

describe('placeCard (winged frame)', () => {
  it('a frame card keeps its wings inside the screen and clear of the hero, plate included', () => {
    const p = placeCard(S, [hero], [], { frame: true });
    expect(p.d).toBeGreaterThanOrEqual(180);
    expect(p.cx - p.d * 0.9).toBeGreaterThanOrEqual(4);
    expect(p.cx + p.d * 0.9).toBeLessThanOrEqual(386);
    expect(p.cy + p.d * 0.6).toBeLessThanOrEqual(hero.y);
    expect(p.collided).toBe(false);
  });
});

import { placeCardFixed, uiScaleOf } from './cardPlace';
describe('placeCardFixed', () => {
  it('depends only on the screen (same answer every time) and stays clear of the HUD', () => {
    for (const sc of [{ w: 390, h: 844 }, { w: 820, h: 1180 }, { w: 844, h: 390 }]) {
      const a = placeCardFixed(sc), b = placeCardFixed({ ...sc });
      expect(a).toEqual(b);
      expect(a.cx).toBe(Math.round(sc.w / 2));
      expect(a.cy - a.d / 2).toBeGreaterThanOrEqual(66);
      expect(a.cy + a.d * 0.62).toBeLessThan(sc.h * 0.75);
    }
  });
});

describe('uiScaleOf', () => {
  it('is 1 on a phone and grows on an iPad, capped', () => {
    expect(uiScaleOf({ w: 390, h: 844 })).toBe(1);
    expect(uiScaleOf({ w: 844, h: 390 })).toBe(1);
    expect(uiScaleOf({ w: 820, h: 1180 })).toBeCloseTo(1.8, 5);
    expect(uiScaleOf({ w: 600, h: 900 })).toBeCloseTo(600 / 390, 5);
  });
  it('the fixed card grows on an iPad', () => {
    expect(placeCardFixed({ w: 820, h: 1180 }).d).toBeGreaterThan(placeCardFixed({ w: 390, h: 844 }).d + 100);
  });
});
