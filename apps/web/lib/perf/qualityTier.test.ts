import { describe, expect, it } from 'vitest';
import { capsFor, createTierController, startTier, tierIndex, tierOfIndex } from './qualityTier';

const run = (c: ReturnType<typeof createTierController>, fps: number, seconds: number) => { const out: string[] = []; for (let i = 0; i < seconds * fps; i++) { const r = c.push(1 / fps); if (r) out.push(r); } return out; };
describe('quality tier', () => {
  it('the opening probe picks the first tier', () => { expect(startTier(14)).toBe('high'); expect(startTier(25)).toBe('mid'); expect(startTier(40)).toBe('low'); expect(startTier(NaN)).toBe('mid'); expect(startTier(0)).toBe('mid'); });
  it('index conversion round-trips', () => { for (const t of ['high', 'mid', 'low'] as const) expect(tierOfIndex(tierIndex(t))).toBe(t); expect(tierOfIndex(9)).toBe('low'); expect(tierOfIndex(-1)).toBe('high'); });
  it('caps shrink with the tier: live 2 / 1 / 0 (each live friend rider costs ~8 draws / 18k tris; the plaza limit is 45 / 80k), cards 24 / 16 / 10', () => { expect([capsFor('high').live, capsFor('mid').live, capsFor('low').live]).toEqual([2, 1, 0]); expect([capsFor('high').cards, capsFor('mid').cards, capsFor('low').cards]).toEqual([24, 16, 10]); expect(capsFor('low').effects).toBeLessThan(capsFor('high').effects); });
  it('steps down one tier after ~2 s under 45 fps, never two at once, and stops at low', () => {
    const c = createTierController('high'); expect(run(c, 30, 2.2)).toEqual(['mid']); expect(run(c, 30, 2.2)).toEqual(['low']); expect(run(c, 30, 10)).toEqual([]); expect(c.tier()).toBe('low');
  });
  it('a short dip does not downgrade (hysteresis), and steady 60 fps upgrades only after ~6 s', () => {
    const c = createTierController('mid'); expect(run(c, 30, 1.2)).toEqual([]); expect(run(c, 60, 5)).toEqual([]); expect(run(c, 60, 2)).toEqual(['high']);
  });
  it('the middle band (45..57 fps) neither downgrades nor upgrades', () => { const c = createTierController('mid'); expect(run(c, 50, 30)).toEqual([]); });
  it('force() resets the windows', () => { const c = createTierController('high'); run(c, 30, 1.8); c.force('mid'); expect(run(c, 30, 1)).toEqual([]); });
});
