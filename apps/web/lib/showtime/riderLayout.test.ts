import { describe, expect, it } from 'vitest';
import { covered, faceBox, placeRider } from './riderLayout';

describe('placeRider: the rider face is never covered', () => {
  // a frame on an iPad: ring at (410, 470) r 160, a two-line plate under it, the rider preferred at the ring's lower left
  const ring = { x: 410, y: 470, r: 160 };
  const plate = { x: 300, y: 600, w: 220, h: 90 };
  it('keeps the preferred spot when the face is clear', () => {
    const p = placeRider({ x: 120, y: 1000 }, 200, { rects: [plate], circles: [ring] }, { w: 820, h: 1180 });
    expect(p.at).toEqual({ x: 120, y: 1000 });
    expect(p.scale).toBe(1);
    expect(p.covered).toBe(0);
  });
  it('moves the rider off the plate (the owner case: the plate over the face)', () => {
    const pref = { x: 300, y: 830 };
    expect(covered(faceBox(pref, 280), { rects: [plate], circles: [ring] })).toBeGreaterThan(0);
    const p = placeRider(pref, 280, { rects: [plate], circles: [ring] }, { w: 820, h: 1180 });
    expect(p.covered).toBe(0);
    const f = faceBox(p.at, 280);
    expect(f.x).toBeGreaterThanOrEqual(0);
    expect(p.at.y + 30).toBeLessThanOrEqual(1180);
  });
  it('works on the matrix sizes with a big frame', () => {
    for (const [w, h] of [[360, 640], [390, 844], [844, 390], [820, 1180], [1180, 820], [800, 800], [1024, 1024], [1440, 900], [1920, 1080]]) {
      const r = Math.min(w, h) * 0.3;
      const rg = { x: w / 2, y: h * 0.42, r };
      const pl = { x: w / 2 - r * 0.8, y: rg.y + r * 0.85, w: r * 1.6, h: r * 0.45 };
      const H = r * 1.75;
      const p = placeRider({ x: w / 2 - r * 0.62, y: rg.y + r * 2.45 }, H, { rects: [pl], circles: [rg] }, { w, h });
      expect(p.covered, `${w}x${h}`).toBe(0);
      expect(p.scale, `${w}x${h}`).toBeGreaterThanOrEqual(0.56);
    }
  });
});
