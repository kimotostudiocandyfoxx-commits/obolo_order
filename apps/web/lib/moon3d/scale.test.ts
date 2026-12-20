import { describe, expect, it } from 'vitest';
import { MOON_FLOAT, MOON_FRIEND, MOON_FRIEND_HEIGHT_UNITS } from '@/lib/trip3d/moonFriendKits';
import { FIG, HERO_H, U } from './feel';
import { DASH_STOP, EYE_FIG, FIGURE_R, FRIEND_H_J, FRIEND_H_U, HERO_H_U, KEEP_OFF, MIN_FEET_J, MOON_DROP, MOON_SINK_J, anchorGap, friendY, headAnchorY, hitOf, S_J } from './scale';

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
});
