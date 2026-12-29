import { describe, expect, it } from 'vitest';
import { PAIR, SCENE_BATI, anchorOrRest, batiArtOf, bob, clampSafe, followersOn, isTablet, sizesFor, spots, stepSpot } from './placement';

const SIZES = [{ w: 360, h: 780 }, { w: 390, h: 844 }, { w: 430, h: 932 }, { w: 820, h: 1180 }, { w: 1180, h: 820 }];
const R = (p: { x: number; y: number }, s: number) => ({ l: p.x - s / 2, r: p.x + s / 2, t: p.y - s / 2, b: p.y + s / 2 });

describe('the follower pair', () => {
  it('stays on screen, above the bottom buttons and below the back-button row for every phone / iPad size and anchor', () => {
    for (const v of SIZES) for (const a of [null, { x: v.w / 2, y: v.h * 0.62 }, { x: 5, y: 5 }, { x: v.w - 3, y: v.h - 3 }, { x: v.w / 2, y: v.h * 0.1, h: 200 }]) for (const mode of ['follow', 'mount'] as const) {
      const sz = sizesFor(v, mode), s = spots(a, v, mode);
      for (const [k, p] of [['bluena', s.bluena], ['bati', s.bati]] as const) {
        const r = R(p, sz[k]);
        expect(r.l).toBeGreaterThanOrEqual(PAIR.side - 0.001);
        expect(r.r).toBeLessThanOrEqual(v.w - PAIR.side + 0.001);
        expect(r.t).toBeGreaterThanOrEqual(PAIR.top - 0.001);
        expect(r.b).toBeLessThanOrEqual(v.h - (isTablet(v) ? PAIR.bottomTablet : PAIR.bottomPhone) + 0.001);
      }
    }
  });
  it('the two never overlap, so a tap on Bati is never taken by Bluena', () => {
    for (const v of SIZES) for (const a of [null, { x: v.w / 2, y: v.h * 0.62 }, { x: v.w - 3, y: v.h * 0.5 }, { x: 4, y: v.h * 0.8 }]) {
      const sz = sizesFor(v), s = spots(a, v);
      expect(Math.hypot(s.bluena.x - s.bati.x, s.bluena.y - s.bati.y)).toBeGreaterThanOrEqual((sz.bluena + sz.bati) / 2 * 0.9 - 0.5);
    }
  });
  it('touch targets are at least 44 px', () => { for (const v of SIZES) for (const m of ['follow', 'mount'] as const) { const s = sizesFor(v, m); expect(Math.min(s.bluena, s.bati)).toBeGreaterThanOrEqual(44); } });
  it('follows the user: moving the anchor moves the pair, with a lag, and a teleport snaps', () => {
    const v = { w: 390, h: 844 }, a0 = { x: 60, y: 500, h: 120 }, a1 = { x: 200, y: 500, h: 120 };
    const t0 = spots(a0, v).bati, t1 = spots(a1, v).bati;
    expect(t1.x).toBeGreaterThan(t0.x);
    const one = stepSpot(t0, t1, 1 / 60, 120);
    expect(one.x).toBeGreaterThan(t0.x); expect(one.x).toBeLessThan(t1.x);
    let c = t0; for (let i = 0; i < 120; i++) c = stepSpot(c, t1, 1 / 60, 120);
    expect(c.x).toBeCloseTo(t1.x, 0);
    expect(stepSpot({ x: 0, y: 0 }, { x: 2000, y: 0 }, 1 / 60, 100)).toEqual({ x: 2000, y: 0 });
    expect(stepSpot(null, t1, 0.016, 100)).toEqual(t1);
  });
  it('the pair is on the right of the user, and swaps to the left at the right edge', () => {
    const v = { w: 390, h: 844 };
    expect(spots({ x: 150, y: 500, h: 110 }, v).bati.x).toBeGreaterThan(150);
    expect(spots({ x: 370, y: 500, h: 110 }, v).bati.x).toBeLessThan(370);
  });
  it('a room with no figure: the pair rests low, in the thumb zone but above the bottom buttons', () => {
    const v = { w: 390, h: 844 }, a = anchorOrRest(null, v), s = spots(null, v);
    expect(a.y).toBeGreaterThan(v.h * 0.55);
    expect(s.bati.y).toBeLessThanOrEqual(v.h - PAIR.bottomPhone);
  });
  it('clampSafe, bob, the Bati picture and the scene table', () => {
    expect(clampSafe({ x: -50, y: -50 }, 56, { w: 390, h: 844 })).toEqual({ x: PAIR.side + 28, y: PAIR.top + 28 });
    expect(bob(1, true)).toBe(0); expect(Math.abs(bob(1, false))).toBeLessThanOrEqual(4);
    expect(batiArtOf('jupiter')).toBe('/lab/bati/jupiter.webp'); expect(batiArtOf('mercury')).toBe('/lab/bati/mercury.webp'); expect(batiArtOf('saturn')).toBe('/talk/bati/stand.webp');
    expect(SCENE_BATI.saturn).toBe('mount'); expect(SCENE_BATI.temple).toBe('follow');
  });
  it('shows only in the new world (core + signed in) or with ?followers=1', () => {
    expect(followersOn({ core: true, signedIn: true })).toBe(true);
    expect(followersOn({ core: true, signedIn: false })).toBe(false);
    expect(followersOn({ core: false, signedIn: true })).toBe(false);
    expect(followersOn({ core: false, signedIn: false, query: '1' })).toBe(true);
  });
});
