import { describe, expect, it } from 'vitest';
import { beamPlan, burstPlan, jupiterInk, leafPlan, PARTY_CONFETTI } from './ink';

describe('client 2026-12-14 (木星を本番レベルに): the shows’ painted ink', () => {
  const ink = jupiterInk('#ffd36b');
  it('the burst is the same every time for a seed, and never an even sunburst', () => {
    const a = burstPlan(5, ink);
    expect(burstPlan(5, ink)).toEqual(a);
    const rays = a.filter((d) => d.anchor === 'start');
    expect(rays.length).toBeGreaterThan(50);
    // the angles are jittered: not all on the same spacing
    const gaps = new Set(rays.slice(0, 12).map((d, i, l) => (i ? (d.rot - l[i - 1].rot).toFixed(3) : 'x')));
    expect(gaps.size).toBeGreaterThan(3);
    // painted from just outside the art, outward
    for (const d of rays) expect(Math.hypot(d.x, d.y)).toBeGreaterThanOrEqual(149);
  });
  it('the leaves are leaf strokes, mostly green', () => {
    const l = leafPlan(3, ink);
    expect(l.every((d) => d.kind === 'feather')).toBe(true);
    expect(l.filter((d) => d.colour === ink.leaf || d.colour === ink.leafDeep).length).toBeGreaterThan(l.length / 2);
  });
  it('a bad beat colour falls back; the confetti has no neon cyan', () => {
    expect(jupiterInk('nope').beat).toBe('#ffd36b');
    expect(PARTY_CONFETTI).not.toContain('#7fe3ff');
  });
  it('a beam fans down from its lamp at the top middle', () => {
    const b = beamPlan(1, '#e98aa8', 200, 800);
    for (const d of b) {
      expect(d.y).toBe(0);
      expect(Math.abs(d.x - 100)).toBeLessThanOrEqual(8);
      expect(Math.abs(d.rot - Math.PI / 2)).toBeLessThanOrEqual(0.13);
    }
  });
});
