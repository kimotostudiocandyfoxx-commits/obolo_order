import { describe, expect, it } from 'vitest';
import { MOON_EARTHS, MOON_GLOW, MOON_STARS } from './MoonSkyFx';
import { PLACE_ASPECT, PLACE_BG, PLACE_FLOOR } from '@/lib/talk/looks';

describe('the chat Moon (client 2026-12-10)', () => {
  it('twinkles only in the sky, clear of the painted Earth', () => {
    expect(MOON_STARS.length).toBeGreaterThan(12);
    for (const s of MOON_STARS) {
      expect(s.v).toBeLessThan(0.56);
      expect(MOON_EARTHS.some((e) => s.u > e.u0 && s.u < e.u1 && s.v > e.v0 && s.v < e.v1)).toBe(false);
    }
  });
  it('has its own picture, shape and floor for the ダチ talk and the group plaza', () => {
    for (const k of ['moonChat', 'moonPlaza'] as const) {
      expect(PLACE_BG[k]).toMatch(/^\/talk\/bg-moon-(chat|plaza)\.webp$/);
      expect(PLACE_ASPECT[k]).toBeCloseTo(1152 / 2048);
      expect(PLACE_FLOOR[k]).toBeGreaterThan(MOON_GLOW[k].v);
    }
  });
});
