import { describe, expect, it } from 'vitest';
import { groupByKind } from './atlas';
import { BrushField, particleAlpha, seeded, sweepAt } from './field';
import { BRUSH_PALETTES, brushPalette } from './palette';

const FRAMES = { bloom: ['b0'], glitter: ['g0', 'g1'], mote: ['m0'], star: ['s0'], thin: ['t0'], trail: ['tr0'], mid: ['md0'], dry: ['d0'], knife: ['k0'] };
const make = (o: { max?: number } = {}) => {
  const f = new BrushField(BRUSH_PALETTES.mars, { seed: 3, ...o });
  f.setFrames(FRAMES);
  f.resize(390, 844);
  return f;
};

describe('brush field (client 2026-12-13)', () => {
  it('a burst lives out its life and is gone', () => {
    const f = make();
    f.glitter(100, 100, 10);
    expect(f.particles.length).toBe(10);
    for (let i = 0; i < 40; i++) f.step(0.05);
    expect(f.particles.length).toBe(0);
    expect(f.busy).toBe(false);
  });

  it('never goes over the density cap, and a burst the member caused wins over ambient motes', () => {
    const f = make({ max: 30 });
    f.motes({ dir: -Math.PI / 2, rate: 400 });
    for (let i = 0; i < 20; i++) f.step(0.05);
    expect(f.particles.length).toBeLessThanOrEqual(30);
    f.glitter(10, 10, 12);
    expect(f.particles.length).toBeLessThanOrEqual(30);
    expect(f.particles.filter((p) => p.comp === 'lighter' && p.twinkle > 0).length).toBeGreaterThan(0);
  });

  it('reduced motion: no motes, streaks or trails, and bursts stay still', () => {
    const f = make();
    f.reduced = true;
    f.motes({ dir: 0, rate: 100 });
    f.streaks({ vanish: { x: 195, y: 400 }, rate: 100 });
    f.step(0.1);
    f.trail(0, 0);
    f.trail(100, 0);
    expect(f.particles.length).toBe(0);
    f.glitter(50, 50, 6);
    f.bloom(50, 50);
    expect(f.particles.every((p) => p.vx === 0 && p.vy === 0 && p.grow === 0)).toBe(true);
  });

  it('a trail is spaced by distance, not by frames', () => {
    const f = make();
    f.trail(0, 0);
    f.trail(5, 0);
    expect(f.particles.length).toBe(0);
    f.trail(40, 0);
    expect(f.particles.length).toBeGreaterThan(0);
  });

  it('streaks rush outward from the vanishing point', () => {
    const f = make();
    f.streaks({ vanish: { x: 195, y: 400 }, rate: 50 });
    f.step(0.1);
    const p = f.particles[0];
    const d0 = Math.hypot(p.x - 195, p.y - 400);
    f.step(0.05);
    expect(Math.hypot(p.x - 195, p.y - 400)).toBeGreaterThan(d0);
  });

  it('alpha fades in and out', () => {
    const f = make();
    f.bloom(10, 10);
    const p = f.particles[0];
    expect(particleAlpha(p)).toBe(0);
    p.age = p.life / 2;
    expect(particleAlpha(p)).toBeGreaterThan(0.5);
    p.age = p.life;
    expect(particleAlpha(p)).toBe(0);
  });

  it('the sweep covers in the middle and says when', () => {
    expect(sweepAt(0, 390, 844).cover).toBe(0);
    expect(sweepAt(0.5, 390, 844).cover).toBeCloseTo(1);
    expect(sweepAt(0.49, 390, 844).covered).toBe(false);
    expect(sweepAt(0.5, 390, 844).covered).toBe(true);
  });

  it('seeded scatter repeats; frames group by kind; every planet has a palette', () => {
    const a = seeded(5);
    const b = seeded(5);
    expect([a(), a()]).toEqual([b(), b()]);
    const g = groupByKind({ z: { s: 0, x: 0, y: 0, w: 1, h: 1, kind: 'mote' }, a: { s: 0, x: 0, y: 0, w: 1, h: 1, kind: 'mote' } });
    expect(g.mote).toEqual(['a', 'z']);
    expect(g.sweep).toEqual([]);
    expect(brushPalette(undefined)).toBe(BRUSH_PALETTES.mars);
    expect(Object.keys(BRUSH_PALETTES)).toHaveLength(9);
  });
});

describe('brush mood presets (client 2026-12-13)', () => {
  const MOOD = { ...FRAMES, smoke: ['sm0'], rune: ['r0'], spiral: ['sp0'], glyph: ['gl0'], burst: ['bu0'], ray: ['ra0'], halo: ['h0'], feather: ['fe0'] };
  it('every preset paints something, lives out and is gone', async () => {
    const { BRUSH_PRESETS } = await import('./field');
    for (const name of BRUSH_PRESETS) {
      const f = new BrushField(BRUSH_PALETTES.moon, { seed: 1 });
      f.setFrames(MOOD);
      f.resize(390, 844);
      f.preset(name, 195, 400);
      if (name === 'magic.trail') f.preset(name, 260, 400);
      expect(f.particles.length, name).toBeGreaterThan(0);
      for (let i = 0; i < 200; i++) f.step(0.05);
      expect(f.particles.length, name).toBe(0);
    }
  });
  it('reduced motion: the presets stay still', () => {
    const f = new BrushField(BRUSH_PALETTES.moon, { seed: 1 });
    f.setFrames(MOOD);
    f.reduced = true;
    f.preset('divine.descend', 100, 300);
    f.preset('magic.cast', 100, 300);
    f.preset('mystic.aura', 100, 300);
    expect(f.particles.every((p) => p.vx === 0 && p.vy === 0 && p.vr === 0 && p.grow === 0)).toBe(true);
  });
});
