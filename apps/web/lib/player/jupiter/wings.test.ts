import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import { flapSeconds, WING_FOLD } from '../../planetTemplate/jupiter';
import { wingScale } from '../../../components/player/jupiterDraw';
import { flyerAt, type Flyer } from './show';
import { makerWings } from './showArts';

describe('client 2026-12-07 (木星ショータイム): the butterflies flap only their wings, like the home', () => {
  it('a wing folds from fully open to the home’s fold, never stretched past open', () => {
    expect(wingScale(1, WING_FOLD)).toBe(1);
    expect(wingScale(0, WING_FOLD)).toBeCloseTo(WING_FOLD);
    expect(wingScale(2, WING_FOLD)).toBe(1);
    expect(wingScale(-1, WING_FOLD)).toBeCloseTo(WING_FOLD);
  });

  it('the beat has the home’s timing: open → folded in flapSeconds, back in the same time', () => {
    const f = { hx: 0.5, hy: 0.4, amp: 0.05, t0: 0, phase: 0, art: 0, done: false, colour: 0 } as unknown as Flyer;
    const half = flapSeconds(0);
    const at = (t: number) => flyerAt(f, t, 'sky', 0.5, 99).flap;
    expect(at(10)).toBeCloseTo(at(10 + 2 * half), 5);
    expect(Math.abs(at(10) - at(10 + half))).toBeGreaterThan(0);
    for (let t = 0; t < 3; t += 0.05) {
      const v = at(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('a member’s measured wing cut goes with their own figure only', () => {
    const work = { id: 'w', author: { id: 'u', name: 'U', wings: { l: 21, r: 74 } } } as unknown as HomeWork;
    expect(makerWings({ figure: '/f.webp', wings: { l: 20, r: 70 } }, work, '/f.webp')).toEqual({ l: 20, r: 70 });
    expect(makerWings(null, work, '/x.webp')).toEqual({ l: 21, r: 74 });
    expect(makerWings({ figure: '/f.webp', wings: null }, work, null)).toBeNull();
  });
});
