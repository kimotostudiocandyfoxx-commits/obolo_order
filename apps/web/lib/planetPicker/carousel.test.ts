import { describe, expect, it } from 'vitest';
import { RING_RULES, atRest, dragPos, liftVelocity, ringOffset, slotOf, springStep, throwTarget, wrapIndex } from './carousel';
import { DEMO_NEWS, PICKER_PLANETS, SKY_SPOT, openPlanets, reasonOf } from './config';

describe('空の惑星ピッカー: the ring', () => {
  it('wraps: after the last planet comes the first, either way', () => {
    expect(wrapIndex(9, 9)).toBe(0);
    expect(wrapIndex(-1, 9)).toBe(8);
    expect(wrapIndex(22, 9)).toBe(4);
    expect(ringOffset(8, 0, 9)).toBe(-1);
    expect(ringOffset(0, 8, 9)).toBe(1);
    expect(ringOffset(4, 0, 9)).toBe(4);
    expect(Math.abs(ringOffset(5, 0.2, 9))).toBeLessThanOrEqual(4.5);
  });

  it('follows the finger 1 : 1', () => {
    expect(dragPos(2, -120, 240)).toBeCloseTo(2.5);
    expect(dragPos(2, 240, 240)).toBeCloseTo(1);
  });

  it('a slow release goes to the nearest planet; a flick goes at least one planet its way and never past the throw limit', () => {
    expect(throwTarget(2.3, 0)).toBe(2);
    expect(throwTarget(2.6, 0.2)).toBe(3);
    // a small thumb flick from planet 2 (only 0.1 dragged) still moves on
    expect(throwTarget(2.1, 1.5)).toBe(3);
    expect(throwTarget(1.9, -1.5)).toBe(1);
    // a strong flick coasts a few planets, capped
    expect(throwTarget(2.2, 9)).toBe(4);
    expect(throwTarget(2.2, 60)).toBe(2 + RING_RULES.maxThrow);
    expect(throwTarget(2.2, -60)).toBe(2 - RING_RULES.maxThrow);
    // unbounded: the ring wraps past the ends
    expect(wrapIndex(throwTarget(8.2, 4), 9)).toBe(0);
  });

  it('settles on the target with a slight overshoot (2–8 %) and comes to rest within 0.8 s', () => {
    let x = 0;
    let v = 0;
    let peak = 0;
    let rest = -1;
    for (let i = 0; i < 120; i++) {
      ({ x, v } = springStep(x, v, 1, 1 / 60));
      peak = Math.max(peak, x);
      if (rest < 0 && atRest(x, v, 1)) rest = (i + 1) / 60;
    }
    expect(peak).toBeGreaterThan(1.02);
    expect(peak).toBeLessThan(1.08);
    expect(rest).toBeGreaterThan(0);
    expect(rest).toBeLessThan(0.8);
    expect(x).toBeCloseTo(1, 3);
  });

  it('a long frame (a busy phone) does not blow the spring up', () => {
    let x = 0;
    let v = 12;
    for (let i = 0; i < 20; i++) ({ x, v } = springStep(x, v, 1, 0.12));
    expect(Number.isFinite(x)).toBe(true);
    expect(Math.abs(x - 1)).toBeLessThan(0.01);
  });

  it('the centred planet is full size; neighbours peek smaller, higher, dimmer; far ones hide', () => {
    const c = slotOf(0, 240);
    expect(c).toMatchObject({ x: 0, scale: 1, opacity: 1 });
    expect(c.y).toBeCloseTo(0);
    const n = slotOf(1, 240);
    expect(n.x).toBeCloseTo(240);
    expect(n.scale).toBeCloseTo(0.52);
    expect(n.y).toBeLessThan(0);
    expect(n.opacity).toBeLessThan(1);
    expect(slotOf(-1, 240).x).toBeCloseTo(-240);
    // parallax: the second one is nearer than two spacings
    expect(slotOf(2, 240).x).toBeLessThan(480);
    expect(slotOf(2, 240).scale).toBeLessThan(n.scale);
    expect(slotOf(3, 240).shown).toBe(false);
    // monotonic: nothing pops while the ring turns
    let last = slotOf(0, 240);
    for (let o = 0.05; o <= 2.4; o += 0.05) {
      const s = slotOf(o, 240);
      expect(s.scale).toBeLessThanOrEqual(last.scale + 1e-9);
      expect(s.x).toBeGreaterThanOrEqual(last.x - 1e-9);
      expect(s.opacity).toBeLessThanOrEqual(last.opacity + 1e-9);
      last = s;
    }
  });

  it('reads the lift speed from the last moments only; a finger that stopped has none', () => {
    expect(liftVelocity([[0, 0], [10, 16], [30, 32], [60, 48]])).toBeCloseTo(60 / 48);
    // dragged fast, then held still for 300 ms, then lifted
    expect(liftVelocity([[0, 0], [200, 50], [200, 350]])).toBe(0);
    expect(liftVelocity([[5, 0]])).toBe(0);
  });
});

describe('空の惑星ピッカー: the places', () => {
  it('nine places, each with a sky spot inside its painting', () => {
    expect(PICKER_PLANETS).toHaveLength(9);
    for (const p of PICKER_PLANETS) {
      const s = SKY_SPOT[p];
      expect(s.cx).toBeGreaterThan(0);
      expect(s.cx).toBeLessThan(1);
      expect(s.cy).toBeGreaterThan(0);
      expect(s.cy).toBeLessThan(0.6);
      expect(s.r).toBeGreaterThan(0.04);
    }
  });

  it('〔コスモス後〕 opens every planet; the story opens them one by one (the Moon always)', () => {
    expect(openPlanets('all').size).toBe(9);
    const some = openPlanets(['saturn', 'jupiter']);
    expect([...some].sort()).toEqual(['jupiter', 'moon', 'saturn']);
  });

  it('gives a short reason to go, with no emoji', () => {
    expect(reasonOf('jupiter', DEMO_NEWS.jupiter, false)).toBe('友だちが3人いるよ');
    expect(reasonOf('mars', DEMO_NEWS.mars, false)).toBe('新しい作品が5つ');
    expect(reasonOf('saturn', DEMO_NEWS.saturn, true)).toBe('いま、ここにいるよ');
    expect(reasonOf('moon', undefined, false)).toBe('つくりに帰ろう');
  });
});
