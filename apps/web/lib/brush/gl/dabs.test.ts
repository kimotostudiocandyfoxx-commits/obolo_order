import { describe, expect, it } from 'vitest';
import { auroraLayers, hemAt, MERCURY_CURTAINS } from './aurora';
import { coverFit, dabState, DAB_FLOATS, DEFAULT_LOOK, nextLod, packDabs, paletteAt, shuffled, type Dab } from './dabs';

const frames = {
  a: { s: 0, x: 100, y: 50, w: 200, h: 100, kind: 'thin' as const },
  b: { s: 1, x: 0, y: 0, w: 64, h: 64, kind: 'mote' as const },
};
const atlas = { frames, sheets: [{ w: 1000, h: 500 }, { w: 640, h: 640 }] };

describe('packDabs', () => {
  it('writes 28 floats a dab, uv from the frame, height from its shape', () => {
    const { data, count } = packDabs([{ frame: 'a', x: 10, y: 20, w: 50, colour: [1, 0, 0, 0.5] }], atlas);
    expect(count).toBe(1);
    expect(data.length).toBe(DAB_FLOATS);
    expect(Array.from(data.slice(0, 6))).toEqual([10, 20, 0, 0, 50, 25]);
    expect(Array.from(data.slice(8, 12))).toEqual([0.1, 0.1, 0.3, 0.3].map((v) => Math.fround(v)));
  });
  it('leaves out dabs whose frame is missing', () => {
    const { count, data } = packDabs([{ frame: 'zz', x: 0, y: 0, w: 1, colour: [1, 1, 1, 1] }, { frame: 'b', x: 0, y: 0, w: 1, colour: [1, 1, 1, 1] }], atlas);
    expect(count).toBe(1);
    expect(data[24]).toBe(1);
  });
});

describe('dabState', () => {
  const d: Dab = { frame: 'a', x: 100, y: 200, w: 10, colour: [1, 1, 1, 0.8], period: 10, t0: 0, fadeIn: 0.2, fadeOut: 0.2, vy: -10 };
  it('fades in, holds and fades out over its life, drifting', () => {
    expect(dabState(d, 0).alpha).toBe(0);
    expect(dabState(d, 5).alpha).toBeCloseTo(0.8);
    expect(dabState(d, 5).y).toBeCloseTo(150);
    expect(dabState(d, 9.99).alpha).toBeLessThan(0.01);
    expect(dabState(d, 15).alpha).toBeCloseTo(0.8);
  });
  it('sways round its place and never further than amp', () => {
    const w: Dab = { frame: 'a', x: 100, y: 200, w: 10, colour: [1, 1, 1, 1], amp: 12, freq: 0.006, speed: 0.4 };
    for (let t = 0; t < 30; t += 0.7) expect(Math.abs(dabState(w, t).x - 100)).toBeLessThanOrEqual(12.0001);
  });
  it('follows the palette by its hue share', () => {
    const h: Dab = { frame: 'a', x: 0, y: 0, w: 1, colour: [0, 0, 0, 1], hue: 1, huePhase: 0 };
    expect(dabState(h, 0, { ...DEFAULT_LOOK, hueSpeed: 0 }).rgb).toEqual(paletteAt(DEFAULT_LOOK.palette, 0));
  });
});

describe('helpers', () => {
  it('cover fit fills the box', () => {
    const f = coverFit(390, 844);
    expect(1536 * f.s).toBeCloseTo(844);
    expect(f.ox).toBeLessThan(0);
  });
  it('LOD steps down on long frames and back up slowly, within bounds', () => {
    let lod = 1;
    for (let i = 0; i < 50; i++) lod = nextLod(lod, 40);
    expect(lod).toBe(0.25);
    lod = nextLod(lod, 10);
    expect(lod).toBeCloseTo(0.255);
    expect(nextLod(1, 10)).toBe(1);
  });
  it('shuffle keeps every item and is repeatable', () => {
    const a = shuffled([1, 2, 3, 4, 5, 6], 3);
    expect(a.slice().sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(shuffled([1, 2, 3, 4, 5, 6], 3)).toEqual(a);
  });
});

describe('aurora', () => {
  const byKind = { aurora: ['a'], thin: ['a'], dry: ['a'], mote: ['b'], sparkle: ['b'], star: ['b'], glitter: ['b'] };
  it('makes about the asked number of dabs, stars as a slow layer', () => {
    const layers = auroraLayers({ total: 2000, byKind, frames });
    const total = layers.reduce((n, l) => n + l.dabs.length, 0);
    expect(total).toBeGreaterThan(1850);
    expect(total).toBeLessThanOrEqual(2010);
    expect(layers.find((l) => l.id === 'stars')?.fps).toBeLessThan(60);
  });
  it('keeps to the sky and the curtain ends fade out', () => {
    const layers = auroraLayers({ total: 3000, byKind, frames });
    for (const l of layers) for (const d of l.dabs) expect(d.y).toBeLessThan(700);
    const hem = hemAt(MERCURY_CURTAINS[0].hem, 0);
    expect(hem.p[0]).toBeCloseTo(-80);
  });
});
