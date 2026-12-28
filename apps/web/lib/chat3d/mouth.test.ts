import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLYPH } from './mouth';

// the calibrated ω of every profile model (public/chat3d/mouth.json, written by scripts/e2e/chat3d-calibrate.mjs): sanity ranges, so a bad re-calibration (wrong blob picked) fails in CI
const table = JSON.parse(readFileSync(new URL('../../public/chat3d/mouth.json', import.meta.url), 'utf8')) as Record<string, { centre: number[]; hw: number; hh: number; rot: number; ink: number[]; fill: number[] }>;
describe('mouth.json', () => {
  it('has the 8 animals and the human base', () => { expect(Object.keys(table).sort()).toEqual(['cat', 'deer', 'dog', 'hamster', 'human', 'koala', 'rabbit', 'sheep', 'wolf']); });
  it('each ω is a small, wide, near-horizontal blob on the face line below the lenses', () => {
    for (const [k, c] of Object.entries(table)) {
      expect(c.hw, k).toBeGreaterThan(0.012); expect(c.hw, k).toBeLessThan(0.045);
      expect(c.hh / c.hw, k).toBeGreaterThan(0.18); expect(c.hh / c.hw, k).toBeLessThan(0.42);
      expect(Math.abs(c.rot), k).toBeLessThan(0.15); expect(c.centre[1], k).toBeGreaterThan(0.66); expect(c.centre[1], k).toBeLessThan(0.82); expect(Math.abs(c.centre[0]), k).toBeLessThan(0.06);
      expect(Math.max(...c.ink), k).toBeLessThan(120); expect(Math.min(...c.fill), k).toBeGreaterThan(100);
    }
  });
  it('the glyph box is wider than the ω (a wide-open mouth fits) and the same for every model (units of hw)', () => { expect(GLYPH.w / 2).toBeGreaterThan(1.5); expect(GLYPH.top).toBeGreaterThan(0.5); expect(GLYPH.bottom).toBeLessThan(-1.2); });
});
