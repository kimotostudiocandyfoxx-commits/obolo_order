import { describe, expect, it } from 'vitest';
import { zoomSpots, ZOOM, type StageSpot } from './speakerZoom';

const spot = (x: number, h = 300): StageSpot => ({ x, bottom: 0, h, z: 2, w: 0.3, chest: false });
const three = () => new Map([['a', spot(0.2)], ['b', spot(0.5)], ['me', spot(0.8)]]);

describe('the speaker zooms in, the others step aside (client 2026-12-09)', () => {
  it('nobody speaking, or one alone: nothing moves', () => {
    const m = three();
    expect(zoomSpots(m, null, 400)).toBe(m);
    const one = new Map([['a', spot(0.5)]]);
    expect(zoomSpots(one, 'a', 400)).toBe(one);
  });

  it('the speaker grows, comes toward the middle and in front; the others shrink, dim and move away', () => {
    const z = zoomSpots(three(), 'a', 400);
    const a = z.get('a')!;
    expect(a.h).toBeCloseTo(300 * ZOOM.grow);
    expect(a.x).toBeGreaterThan(0.2);
    expect(a.z).toBeGreaterThanOrEqual(4);
    expect(a.dim).toBe(false);
    const b = z.get('b')!;
    expect(b.x).toBeGreaterThan(0.5);
    expect(b.h).toBeCloseTo(300 * ZOOM.shrink);
    expect(b.dim).toBe(true);
  });

  it('never off the screen, never taller than the stage allows', () => {
    const z = zoomSpots(new Map([['a', spot(0.5, 390)], ['b', spot(0.93)]]), 'a', 400);
    expect(z.get('a')!.h).toBeLessThanOrEqual(400 * ZOOM.max);
    expect(z.get('b')!.x).toBeLessThanOrEqual(1 - ZOOM.edge);
  });

  it('calm (ひかえめ, reduced motion): half as far', () => {
    const strong = zoomSpots(three(), 'b', 400).get('b')!.h;
    const calm = zoomSpots(three(), 'b', 400, { calm: true }).get('b')!.h;
    expect(calm - 300).toBeCloseTo((strong - 300) / 2);
  });
});
