import { describe, expect, it } from 'vitest';
import { DIVE_PALETTES, enterFxOf, tunnelStrokes } from './DoorDive';

describe('the door dive', () => {
  it('is the default door transition; ?enterfx=wipe keeps the old wipe', () => {
    expect(enterFxOf('')).toBe('dive');
    expect(enterFxOf('?enterfx=dive')).toBe('dive');
    expect(enterFxOf('?enterfx=wipe')).toBe('wipe');
  });
  it('closes in like a tunnel: strokes far from the door are painted first, the door last; they point toward the door', () => {
    const W = 390, H = 844, fx = 200, fy = 460;
    const s = tunnelStrokes(W, H, fx, fy, DIVE_PALETTES.jupiter, 3);
    expect(s.length).toBeGreaterThan(250);
    expect(s.length).toBeLessThan(700);
    const first = [...s].sort((a, b) => a.t - b.t).slice(0, 60), last = [...s].sort((a, b) => a.t - b.t).slice(-60);
    const avg = (l: typeof s) => l.reduce((n, x) => n + x.rho, 0) / l.length;
    expect(avg(first)).toBeGreaterThan(avg(last) * 2);
    // most strokes end nearer the door than they start
    const inward = s.filter((x) => Math.hypot(x.pts[x.pts.length - 1][0] - fx, x.pts[x.pts.length - 1][1] - fy) < Math.hypot(x.pts[0][0] - fx, x.pts[0][1] - fy)).length;
    expect(inward / s.length).toBeGreaterThan(0.8);
  });
  it('has a palette per planet (Jupiter warm, Mercury mint / pearl / coral)', () => {
    expect(DIVE_PALETTES.jupiter.length).toBeGreaterThan(3);
    expect(DIVE_PALETTES.mercury).toContain('#f2a7a0');
  });
});
