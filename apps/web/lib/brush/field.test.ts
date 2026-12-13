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
  // 2026-12-13: the world elements (clouds, veils, aurora) live up to ~20 s, so the run is 25 s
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
      for (let i = 0; i < 500; i++) f.step(0.05);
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

describe('brush unfolding (client 2026-12-13: never all at once)', () => {
  const MOOD = { ...FRAMES, bold: ['bo0'], smoke: ['sm0'], rune: ['r0'], spiral: ['sp0'], glyph: ['gl0'], burst: ['bu0'], ray: ['ra0'], halo: ['h0'], feather: ['fe0'] };
  const field = () => {
    const f = new BrushField(BRUSH_PALETTES.mars, { seed: 2 });
    f.setFrames(MOOD);
    f.resize(390, 844);
    return f;
  };

  it('a long stroke is drawn on from its tip: its head runs out, then its tail lifts off', async () => {
    const { revealWindow } = await import('./field');
    const f = field();
    f.stroke(20, 400, 360, 380, { glints: false });
    const p = f.particles[0];
    expect(revealWindow(p)).toEqual({ a: 0, b: 0, edge: true });
    f.step(Math.min(0.1, p.reveal / 3));
    const mid = revealWindow(p)!;
    expect(mid.b).toBeGreaterThan(0.1);
    expect(mid.b).toBeLessThan(1);
    expect(mid.edge).toBe(true);
    for (let t = 0; t < p.reveal; t += 0.05) f.step(0.05);
    expect(revealWindow(p)).toEqual({ a: 0, b: 1, edge: false });
    // in its fade-out the tail lifts off
    p.age = p.life - p.fadeOut / 2;
    expect(revealWindow(p)!.a).toBeGreaterThan(0);
  });

  it('the glyph circle: its rim is painted round as a chain of small strokes (never a clipped sprite), the diamonds come last', () => {
    const f = field();
    f.setFrames({ ...MOOD, thin: ['th0'], mid: ['mi0'], trail: ['tr0'], dry: ['dr0'], star: ['st0'] });
    f.preset('magic.cast', 195, 400, 120);
    // no part is traced by clipping (the old straight radial cut)
    expect(f.particles.every((p) => p.arc === 0)).toBe(true);
    // the rim strokes (the outer ring); the spirals and burst inside are chains too, but come after the diamonds
    const rim = f.particles.filter((p) => ['th0', 'mi0', 'tr0', 'dr0'].includes(p.frame) && p.reveal > 0 && Math.hypot(p.x - 195, (p.y - 400) / 0.92) > 95);
    expect(rim.length).toBeGreaterThan(18);
    // laid one after another round the ring
    expect(new Set(rim.map((p) => p.delay.toFixed(3))).size).toBeGreaterThan(15);
    const stars = f.particles.filter((p) => p.frame === 'st0' && p.size >= 18);
    expect(stars.length).toBeGreaterThan(0);
    const rimDone = Math.max(...rim.map((p) => p.delay));
    expect(Math.min(...stars.map((p) => p.delay))).toBeGreaterThan(rimDone);
    // and the diamonds pop one by one
    expect(new Set(stars.map((p) => p.delay.toFixed(3))).size).toBe(stars.length);
  });

  it('spirals are painted from the outer tip curling inward, never a spiral or burst sprite popping in (client 2026-12-13 (5))', () => {
    const f = field();
    f.setFrames({ ...MOOD, thin: ['th0'], mid: ['mi0'], trail: ['tr0'], dry: ['dr0'], star: ['st0'] });
    f.preset('magic.cast', 195, 400, 120);
    expect(f.particles.some((p) => p.frame === 'sp0' || p.frame === 'bu0')).toBe(false);
    // one spiral: a chain laid along a curve whose distance to its centre shrinks as the delay grows (outer tip first)
    const c = f.particles.filter((p) => p.reveal > 0 && p.delay > 1.2).sort((a, b) => a.delay - b.delay);
    expect(c.length).toBeGreaterThan(30);
    const t = new BrushField(BRUSH_PALETTES.mars, { seed: 3 });
    t.setFrames({ ...MOOD, thin: ['th0'], mid: ['mi0'], trail: ['tr0'] });
    t.spiralChain(200, 400, 40, 6, 0, 1.15, 1, 12, { kinds: ['thin'], colour: () => '#fff', size: [16, 20], dur: 0.5 });
    const s = [...t.particles].sort((a, b) => a.delay - b.delay);
    const d = s.map((p) => Math.hypot(p.x - 200, p.y - 400));
    expect(d[0]).toBeGreaterThan(35);
    expect(d[d.length - 1]).toBeLessThan(10);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeLessThanOrEqual(d[i - 1] + 0.5);
    // each part is drawn on from its own head (no part appears all at once), one after another
    expect(s.every((p) => p.reveal > 0)).toBe(true);
    expect(new Set(s.map((p) => p.delay.toFixed(3))).size).toBeGreaterThanOrEqual(s.length - 1);
  });

  it('magic.trail leaves small painted curls, not spiral sprites', () => {
    const f = field();
    f.setFrames({ ...MOOD, thin: ['th0'], trail: ['tr0'] });
    f.preset('magic.trail', 100, 400, 60);
    f.preset('magic.trail', 160, 400, 60);
    expect(f.particles.some((p) => p.frame === 'sp0')).toBe(false);
    expect(f.particles.filter((p) => p.reveal > 0).length).toBeGreaterThanOrEqual(5);
  });

  it('big shapes are many small strokes: a descent\'s rays and a halo are chains, a long stroke is segments', () => {
    const g = field();
    g.setFrames({ ...MOOD, thin: ['th0'], trail: ['tr0'], mid: ['mi0'] });
    g.preset('divine.descend', 195, 400);
    const rays = g.particles.filter((p) => p.reveal > 0 && p.comp === 'lighter');
    expect(rays.length).toBeGreaterThan(30);
    expect(new Set(rays.map((p) => p.delay.toFixed(3))).size).toBeGreaterThan(10);
    // no stroke is asked to be huge
    expect(Math.max(...g.particles.map((p) => p.size))).toBeLessThan(200);
    const s = field();
    s.stroke(10, 400, 380, 360, { glints: false });
    expect(s.particles.length).toBeGreaterThan(2);
    expect(Math.max(...s.particles.map((p) => p.size))).toBeLessThan(200);
  });

  it('a waiting part shows nothing and does not move until its turn', () => {
    const f = field();
    f.preset('divine.descend', 195, 400);
    const late = f.particles.filter((p) => p.delay > 0.5);
    expect(late.length).toBeGreaterThan(0);
    const y0 = late.map((p) => p.y);
    f.step(0.1);
    expect(late.every((p) => particleAlpha(p) === 0)).toBe(true);
    expect(late.map((p) => p.y)).toEqual(y0);
  });

  it('reduced motion: no drawing on, no tracing, no unfolding — a plain fade', () => {
    const f = field();
    f.reduced = true;
    f.preset('magic.cast', 195, 400);
    f.preset('divine.descend', 195, 400);
    f.stroke(0, 0, 300, 0);
    expect(f.particles.every((p) => p.reveal === 0 && p.arc === 0 && p.delay === 0)).toBe(true);
  });

  it('the sweep wipe covers when its stroke is fully drawn, and lifts off after', async () => {
    const { sweepReveal } = await import('./field');
    expect(sweepReveal(0)).toEqual({ a: 0, b: 0 });
    expect(sweepReveal(0.5)).toEqual({ a: 0, b: 1 });
    expect(sweepReveal(1)).toEqual({ a: 1, b: 1 });
  });
});

describe('bristle head (client 2026-12-13 (3): never a straight cut)', () => {
  it('a moving head is ragged and rounded: the lanes stop at different places, the middle leading the edges on average', async () => {
    const { bristleLanes } = await import('./field');
    const lanes = bristleLanes(0.37, 9, 0, 0.5, 0.2, 0.08, 0.02);
    const bs = lanes.map((l) => l.b);
    expect(new Set(bs.map((b) => b.toFixed(4))).size).toBeGreaterThan(5);
    const mid = bs[4];
    const edges = (bs[0] + bs[8]) / 2;
    expect(mid).toBeGreaterThan(edges);
    // some bristle may run ahead of the line, but never past the end
    bs.forEach((b) => expect(b).toBeLessThanOrEqual(1));
  });
  it('a finished stroke is whole (the lag melts away at the end)', async () => {
    const { bristleLanes } = await import('./field');
    bristleLanes(0.9, 9, 0, 1, 3, 0.1, 0.03).forEach((l) => expect(l.b).toBeCloseTo(1, 5));
  });
  it('a lifting tail is ragged too, and never passes a lane\'s head', async () => {
    const { bristleLanes } = await import('./field');
    const lanes = bristleLanes(0.2, 9, 0.3, 1, 1, 0.08, 0.02);
    expect(new Set(lanes.map((l) => l.a.toFixed(4))).size).toBeGreaterThan(5);
    lanes.forEach((l) => expect(l.a).toBeLessThanOrEqual(l.b));
  });
  it('a traced ring\'s head is ragged and complete at the end', async () => {
    const { ringLanes } = await import('./field');
    const mid = ringLanes(0.5, 7, Math.PI, 0.4);
    expect(new Set(mid.map((a) => a.toFixed(3))).size).toBeGreaterThan(4);
    ringLanes(0.5, 7, Math.PI * 2, 2).forEach((a) => expect(a).toBeCloseTo(Math.PI * 2, 5));
  });
});

describe('brush world elements (client 2026-12-13)', () => {
  it('each element paints with its own kind, or borrows a near stroke before its sprites are packed', async () => {
    const { BRUSH_PRESETS } = await import('./field');
    const els = BRUSH_PRESETS.filter((n) => !/^(mystic|magic|divine|ink)\./.test(n));
    expect(els).toEqual(['water.fall', 'water.ripple', 'fire.flame', 'ember.rise', 'sky.cloud', 'star.sparkle', 'light.ray', 'light.arc', 'mist.veil', 'weather.rain', 'weather.snow', 'aurora.ribbon', 'glitter.fall']);
    const own = { ...FRAMES, water: ['w0'], spray: ['s0'], flame: ['f0'], ember: ['e0'], cloud: ['c0'], sparkle: ['k0'], ray: ['r0'], veil: ['v0'], rain: ['n0'], snow: ['o0'], aurora: ['a0'], ripple: ['p0'] };
    for (const name of els) {
      const f = new BrushField(BRUSH_PALETTES.mars, { seed: 3 });
      f.setFrames(own);
      f.resize(390, 844);
      f.preset(name, 195, 300, 120);
      expect(f.particles.length, name).toBeGreaterThan(0);
      // borrowing: only the old kinds packed, still something is drawn
      const g = new BrushField(BRUSH_PALETTES.mars, { seed: 3 });
      g.setFrames({ ...FRAMES, smoke: ['sm0'], ray: ['ra0'], halo: ['h0'], feather: ['fe0'] });
      g.resize(390, 844);
      g.preset(name, 195, 300, 120);
      expect(g.particles.length, `${name} (borrowed)`).toBeGreaterThan(0);
    }
  });
  it('a falling stream moves down, a flame moves up', () => {
    const f = new BrushField(BRUSH_PALETTES.mars, { seed: 5 });
    f.setFrames({ ...FRAMES, water: ['w0'], spray: ['s0'], flame: ['f0'], ember: ['e0'] });
    f.preset('water.fall', 100, 100, 200);
    expect(f.particles.filter((p) => p.frame === 'w0').every((p) => p.vy > 0)).toBe(true);
    const g = new BrushField(BRUSH_PALETTES.mars, { seed: 5 });
    g.setFrames({ ...FRAMES, flame: ['f0'], ember: ['e0'] });
    g.preset('fire.flame', 100, 100, 30);
    expect(g.particles.filter((p) => p.frame === 'f0').every((p) => p.vy < 0)).toBe(true);
  });
});

describe('ink magic for the homes (client 2026-12-13)', () => {
  it('each ink mark paints in the given colour, painted over (not added light), and is gone after', async () => {
    const { BRUSH_PRESETS } = await import('./field');
    const inks = BRUSH_PRESETS.filter((n) => n.startsWith('ink.'));
    expect(inks.length).toBe(14);
    for (const name of inks.filter((n) => !['ink.dabs', 'ink.glint', 'ink.puff', 'ink.burst', 'ink.dot'].includes(n))) {
      const f = new BrushField(BRUSH_PALETTES.moon, { seed: 7 });
      f.setFrames(FRAMES);
      f.resize(390, 844);
      f.preset(name, 195, 500, 60, '#ff7ab6');
      expect(f.particles.length, name).toBeGreaterThan(0);
      expect(f.particles.some((p) => p.colour === '#ff7ab6'), name).toBe(true);
      expect(f.particles.every((p) => p.comp === 'source-over'), name).toBe(true);
      for (let i = 0; i < 200; i++) f.step(0.05);
      expect(f.particles.length, name).toBe(0);
    }
  });
});

describe('dab marks in a set of colours (client 2026-12-13, ホーム第3弾)', () => {
  const SET = ['#eef0f8', '#c9b8ff', '#9fb8ff', '#f1d58e'];
  it('each dab mark paints from the set, small, and is gone after', async () => {
    for (const name of ['ink.dabs', 'ink.glint', 'ink.puff', 'ink.burst', 'ink.dot'] as const) {
      const f = new BrushField(BRUSH_PALETTES.moon, { seed: 3 });
      f.setFrames({ ...FRAMES, cloud: ['c0'], smoke: ['s0'], sparkle: ['sp0'] });
      f.resize(390, 844);
      f.preset(name, 195, 500, 60, SET, { dab: 5 });
      expect(f.particles.length, name).toBeGreaterThan(0);
      expect(f.particles.some((p) => SET.includes(p.colour)), name).toBe(true);
      for (let i = 0; i < 200; i++) f.step(0.05);
      expect(f.particles.length, name).toBe(0);
    }
  });
  it('an arc of dabs runs round the ellipse in order, each dab small', () => {
    const f = new BrushField(BRUSH_PALETTES.moon, { seed: 3 });
    f.setFrames(FRAMES);
    f.preset('ink.dabs', 200, 300, 80, SET, { a0: 0, sweep: Math.PI, ry: 20, dab: 6, n: 10, dur: 1 });
    expect(f.particles).toHaveLength(10);
    // the near half (sin > 0): every dab at or below the centre
    expect(f.particles.every((p) => p.y >= 300 - 2)).toBe(true);
    expect(f.particles.every((p) => p.size <= 6 * 1.4)).toBe(true);
    const d = f.particles.map((p) => p.delay);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
  });
});
