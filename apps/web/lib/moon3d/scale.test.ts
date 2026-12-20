import { describe, expect, it } from 'vitest';
import { MOON_FLOAT, MOON_FRIEND, MOON_FRIEND_HEIGHT_UNITS } from '@/lib/trip3d/moonFriendKits';
import { FIG, HERO_H, U } from './feel';
import { WALK } from '@/lib/trip3d/moonWalk';
import { FSCALE_DEFAULT, FIGURE_WIDTH_PER_HEIGHT, MATTRESS, fscaleFrom, scaleFor, DASH_STOP, EYE_FIG, FIGURE_R, FRIEND_H_J, FRIEND_H_U, HERO_H_U, KEEP_OFF, MIN_FEET_J, MOON_DROP, MOON_SINK_J, anchorGap, friendY, headAnchorY, hitOf, S_J } from './scale';

describe('Moon friend size numbers come from the kit constants', () => {
  it('the figure is 1.276x a Jupiter friend, and 0.81 figure units tall at the Jupiter scale', () => {
    expect(S_J).toBe(FIG);
    expect(FRIEND_H_J).toBeCloseTo(MOON_FRIEND.height * FIG, 6);
    expect(FRIEND_H_J / (0.635 * FIG)).toBeCloseTo(MOON_FRIEND_HEIGHT_UNITS, 3);
    expect(FRIEND_H_U).toBeCloseTo(FRIEND_H_J * U, 6);
    expect(HERO_H_U).toBeCloseTo(FRIEND_H_U, 6); // the Moon-bodied hero is the same figure
    expect(FRIEND_H_J).toBeLessThan(HERO_H); // still smaller than the walking avatar (2.9)
  });
  it('the hit circle and the bubble anchor scale with KitDraw.s', () => {
    const h = hitOf(0, FIG);
    expect(h.cy).toBeCloseTo(MOON_FRIEND.hitCy * FIG, 6);
    expect(h.r).toBeCloseTo(MOON_FRIEND.hitR * FIG, 6);
    expect(hitOf(0, FIG / 2).r).toBeCloseTo(h.r / 2, 6);
    expect(headAnchorY(1, FIG)).toBeGreaterThan(1 + MOON_FRIEND.headTop * FIG);
  });
  it('a risen friend keeps its boots above the ground; a sunk one is wholly below it', () => {
    for (const fy of [1.6, 2.1]) {
      const y = friendY(fy, 0, 1);
      expect(y + (MOON_FLOAT.hover + MOON_FLOAT.feet) * FIG).toBeGreaterThanOrEqual(MIN_FEET_J - 1e-6);
      const low = friendY(fy, -1, 1);
      expect(low + (MOON_FLOAT.hover + MOON_FLOAT.feet) * FIG).toBeGreaterThan(0);
      expect(friendY(fy, 0, 0) + MOON_FRIEND.headTop * FIG * 0.05).toBeLessThan(0); // the scaled-down head at k = 0 is under the ground
    }
    expect(MOON_SINK_J).toBeGreaterThan(1.6);
    expect(MOON_DROP).toBeGreaterThan(0);
  });
  it('the dash stops outside both figures, the keep-off is nearer than the dash stop, and anchors are never closer than Jupiter allowed', () => {
    expect(DASH_STOP).toBeGreaterThan(1.6);
    expect(DASH_STOP).toBeGreaterThan(2 * FIGURE_R + 1);
    expect(KEEP_OFF).toBeGreaterThan(2 * FIGURE_R);
    expect(KEEP_OFF).toBeLessThan(DASH_STOP);
    expect(anchorGap(0.8, 0.8)).toBeGreaterThanOrEqual(3.2);
    expect(anchorGap(2.2, 2.2)).toBeGreaterThan(anchorGap(0.8, 0.8));
  });
  it('the eye is in the middle of the face', () => { expect(EYE_FIG).toBeGreaterThan(MOON_FLOAT.neck); expect(EYE_FIG).toBeLessThan(MOON_FRIEND.headTop); });
  it('fscale 1 is exactly the constants; every size number scales together', () => {
    const a = scaleFor(1), b = scaleFor(1.6);
    expect(a.S_J).toBe(S_J); expect(a.DASH_STOP).toBeCloseTo(DASH_STOP, 9); expect(a.KEEP_OFF).toBeCloseTo(KEEP_OFF, 9); expect(a.MOON_SINK_J).toBeCloseTo(MOON_SINK_J, 9); expect(a.friendY(1.6, 0.3, 0.5)).toBeCloseTo(friendY(1.6, 0.3, 0.5), 9);
    for (const k of ['S_J', 'S_U', 'FRIEND_H_J', 'FIGURE_R', 'MOON_SINK_J', 'HERO_FLOAT_J', 'HERO_H_U'] as const) expect(b[k] / a[k]).toBeCloseTo(1.6, 6);
    expect(b.DASH_STOP).toBeGreaterThan(a.DASH_STOP); expect(b.anchorGap(1, 1)).toBeGreaterThan(a.anchorGap(1, 1));
    expect(b.hitOf(0, b.S_J).r / a.hitOf(0, a.S_J).r).toBeCloseTo(1.6, 6);
  });
  it('?fscale parses 0.5..3, default 1.8', () => { expect(fscaleFrom(null)).toBe(FSCALE_DEFAULT); expect(fscaleFrom('1.6')).toBe(1.6); expect(fscaleFrom('1')).toBe(1); expect(fscaleFrom('x')).toBe(FSCALE_DEFAULT); expect(fscaleFrom('9')).toBe(FSCALE_DEFAULT); });
  it('the default scale (1.8): a lying figure fits the sofa B mattress with room for a second person: 40-65% of its length, under half its width, two side by side under its width', () => {
    const sc = scaleFor(FSCALE_DEFAULT);
    expect(sc.FRIEND_H_U / MATTRESS.length).toBeGreaterThanOrEqual(0.4); expect(sc.FRIEND_H_U / MATTRESS.length).toBeLessThanOrEqual(0.65);
    expect((sc.FRIEND_H_U * FIGURE_WIDTH_PER_HEIGHT) / MATTRESS.width).toBeLessThanOrEqual(0.5);
    expect(2 * sc.FRIEND_H_U * FIGURE_WIDTH_PER_HEIGHT).toBeLessThan(MATTRESS.width);
    expect(scaleFor(FSCALE_DEFAULT).groundY(1)).toBeLessThan(0);
  });
  it('the walking body is scaled so a walking friend is as tall as the floating one (and the hero); it stands on the ground', () => {
    const f = scaleFor(FSCALE_DEFAULT), w = scaleFor(FSCALE_DEFAULT, 'walk');
    expect(w.FRIEND_H_U).toBeCloseTo(f.FRIEND_H_U, 9); expect(w.HERO_H_U).toBeCloseTo(f.HERO_H_U, 9); expect(w.S_U).toBeGreaterThan(f.S_U);
    expect(w.feetOff).toBe(0); expect(f.feetOff).toBeGreaterThan(0); expect(w.groundY(1)).toBeCloseTo(0, 9); expect(w.groundY(0)).toBeLessThan(0);
    expect(w.hitOf(0, w.S_J).r).toBeCloseTo(WALK.hitR * w.S_J, 9); expect(w.headAnchorY(0, 1)).toBeGreaterThan(WALK.height);
  });
});
