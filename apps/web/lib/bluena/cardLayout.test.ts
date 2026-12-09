import { describe, expect, it } from 'vitest';
import { ARC_MAX, arcWidth, cardAfterSwipe, cardMode, cardPlace, dealDelay } from './cardLayout';

describe('the arc fits the screen', () => {
  it('four cards on an 820px iPad never cross the edge', () => {
    const w = arcWidth(4, 820, 186);
    const outer = cardPlace(3, 4, 'arc', 0, w);
    expect(outer.x + w / 2).toBeLessThanOrEqual(410);
    expect(arcWidth(2, 1180, 186)).toBe(186);
  });
});

describe('Bluena result cards (client 2026-12-09: several found must show at a glance)', () => {
  it('arc on a wide screen with ≤ 4, peek otherwise', () => {
    expect(cardMode(3, true)).toBe('arc');
    expect(cardMode(ARC_MAX, true)).toBe('arc');
    expect(cardMode(5, true)).toBe('peek');
    expect(cardMode(3, false)).toBe('peek');
    expect(cardMode(0, true)).toBe('peek');
  });

  it('arc: every card visible, symmetric, the middle highest', () => {
    const p = [0, 1, 2].map((k) => cardPlace(k, 3, 'arc', 0, 140));
    expect(p.every((c) => c.opacity === 1 && c.tappable)).toBe(true);
    expect(p[0].x).toBeCloseTo(-p[2].x);
    expect(p[1].x).toBe(0);
    expect(p[1].y).toBeLessThan(p[0].y);
  });

  it('peek: the middle card full, both neighbours visible and smaller, far ones hidden', () => {
    const at = (k: number) => cardPlace(k, 8, 'peek', 3, 140);
    expect(at(3)).toMatchObject({ x: 0, scale: 1, opacity: 1 });
    expect(at(2).opacity).toBeGreaterThan(0.5);
    expect(at(4).opacity).toBeGreaterThan(0.5);
    expect(at(2).x).toBeLessThan(0);
    expect(at(4).x).toBeGreaterThan(0);
    expect(at(4).scale).toBeLessThan(1);
    expect(at(6).opacity).toBe(0);
    expect(at(0).opacity).toBe(0);
    expect(at(3).z).toBeGreaterThan(at(4).z);
  });

  it('the first card of three still shows the next one peeking', () => {
    expect(cardPlace(1, 3, 'peek', 0, 140).opacity).toBeGreaterThan(0.5);
  });

  it('a swipe moves by whole cards and stops at the ends', () => {
    expect(cardAfterSwipe(0, 3, -80, 140)).toBe(1);
    expect(cardAfterSwipe(0, 3, -300, 140)).toBe(2);
    expect(cardAfterSwipe(0, 3, 200, 140)).toBe(0);
    expect(cardAfterSwipe(2, 3, -200, 140)).toBe(2);
    expect(cardAfterSwipe(0, 1, -200, 140)).toBe(0);
  });

  it('cards are dealt in one after another, capped', () => {
    expect(dealDelay(0)).toBe(0);
    expect(dealDelay(1)).toBeGreaterThan(0);
    expect(dealDelay(20)).toBe(dealDelay(7));
  });
});
