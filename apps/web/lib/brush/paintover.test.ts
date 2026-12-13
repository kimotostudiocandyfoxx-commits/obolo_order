import { describe, expect, it } from 'vitest';
import { BRUSH_PALETTES } from './palette';
import { flowAngle, MAX_SPRITE_SCALE, planPaintOver, spriteScale, waveAt } from './paintover';

const KINDS = { knife: ['k0', 'k1'], dry: ['d0'], mid: ['m0', 'm1'], bold: ['b0'], trail: ['t0'], thin: ['n0'] };

describe('paint-over wipe (client 2026-12-13 (4): many small strokes, never a stretched sprite)', () => {
  const plan = planPaintOver(390, 844, KINDS, BRUSH_PALETTES.mars, { seed: 0.3, seconds: 1.5 });

  it('covers the screen with hundreds of small strokes within the budget, then lifts them off', () => {
    expect(plan.cover.length).toBeGreaterThan(300);
    expect(plan.cover.length).toBeLessThanOrEqual(640);
    expect(plan.lift.length).toBeGreaterThan(80);
    expect(Math.max(...plan.cover.map((s) => s.size))).toBeLessThan(170);
    expect(plan.coveredAt).toBeLessThanOrEqual(plan.liftAt);
    expect(plan.liftAt).toBeLessThan(plan.end);
    expect(plan.end).toBeLessThan(1.8);
    expect(plan.lift.every((s) => s.comp === 'destination-out')).toBe(true);
  });

  it('every point of the screen is under some stroke (no holes in the cover)', () => {
    for (let y = 0; y <= 844; y += 23) {
      for (let x = 0; x <= 390; x += 23) {
        const near = plan.cover.some((s) => Math.hypot(s.x - x, s.y - y) < s.size * 0.42);
        expect(near, `${x},${y}`).toBe(true);
      }
    }
  });

  it('the paint arrives in a wave from the lower left (later further away), with a ragged front', () => {
    const near = plan.cover.filter((s) => Math.hypot(s.x, 844 - s.y) < 200);
    const far = plan.cover.filter((s) => Math.hypot(s.x, 844 - s.y) > 750);
    const avg = (a: { start: number }[]) => a.reduce((t, s) => t + s.start, 0) / a.length;
    expect(avg(far)).toBeGreaterThan(avg(near) + 0.2);
    // the front is not a straight line: two points the same distance away arrive at different moments
    expect(Math.abs(waveAt(300, 844 - 300, 390, 844) - waveAt(424 * 0.99, 844 - 1, 390, 844))).toBeGreaterThan(0.005);
  });

  it('the strokes swirl: the flow field turns across the screen', () => {
    const angles = [0, 1, 2, 3, 4].map((i) => flowAngle(80 + i * 60, 200 + i * 120, 390, 844, 0.3));
    expect(angles.every(Number.isFinite)).toBe(true);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(0.6);
  });

  it('a sprite is only ever scaled uniformly and never past MAX_SPRITE_SCALE device px per source px', () => {
    expect(spriteScale(100, 400, 2)).toBe(0.25);
    expect(spriteScale(2000, 400, 2)).toBe(MAX_SPRITE_SCALE / 2);
    expect(spriteScale(2000, 400, 1)).toBe(MAX_SPRITE_SCALE);
  });
});
