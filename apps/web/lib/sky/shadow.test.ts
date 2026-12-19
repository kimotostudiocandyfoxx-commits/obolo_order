import { describe, expect, it } from 'vitest';
import { CLOUD_Y, SHADOW_FADE, heroShadowAt } from './shadow';
import { ISLAND_TOP, FLY_Y } from '@/components/sky/skyCam';
import { HOME_ISLAND } from './islands';

describe("the flier's shadow (owner 12/19)", () => {
  it('lies straight below the hero on the island top while over an island (lift-off / descent onto My Jupiter)', () => {
    const s = heroShadowAt(3, 4, ISLAND_TOP + 3, [HOME_ISLAND]);
    expect(s.y).toBeCloseTo(ISLAND_TOP + 0.25, 5);
    expect(s.k).toBeGreaterThan(0.9);
  });
  it('grows and sharpens as the hero nears the ground; fades out cleanly high up', () => {
    const hs = [80, 60, 40, 20, 5].map((h) => heroShadowAt(0, 0, ISLAND_TOP + h, [HOME_ISLAND]));
    for (let i = 1; i < hs.length; i++) (expect(hs[i].k).toBeGreaterThanOrEqual(hs[i - 1].k), expect(hs[i].size).toBeLessThan(hs[i - 1].size));
    // at cruise height over an island only a faint trace; gone past SHADOW_FADE
    expect(heroShadowAt(0, 0, FLY_Y, [HOME_ISLAND]).k).toBeLessThan(0.1);
    expect(heroShadowAt(0, 0, ISLAND_TOP + SHADOW_FADE + 1, [HOME_ISLAND]).k).toBe(0);
  });
  it('over open sky there is no island under the hero: the cloud sea, far below, so no shadow at cruise height', () => {
    const s = heroShadowAt(500, 500, FLY_Y, [HOME_ISLAND]);
    expect(s.y).toBe(CLOUD_Y);
    expect(s.k).toBe(0);
  });
});
