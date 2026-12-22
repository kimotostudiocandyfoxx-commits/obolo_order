import { describe, expect, it } from 'vitest';
import { POOF, fadeStyle, poofPhase, poofSpots, poofTotalMs } from './poof';

let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
describe('the poof timing', () => {
  it('about 0.5 to 0.7 s in total, grows to the peak then fades', () => {
    expect(poofTotalMs()).toBeGreaterThanOrEqual(500); expect(poofTotalMs()).toBeLessThanOrEqual(700);
    expect(poofPhase(0)).toEqual({ phase: 'grow', k: 0 });
    expect(poofPhase(POOF.peakMs - 1).phase).toBe('grow');
    expect(poofPhase(POOF.peakMs).phase).toBe('fade');
    expect(poofPhase(poofTotalMs()).phase).toBe('done');
  });
  it('the 2D puff starts exactly as the 3D one ends and ends gone', () => {
    const a = fadeStyle(0), b = fadeStyle(1);
    expect(a).toEqual({ scale: 1, rise: 0, opacity: 1 });
    expect(b.opacity).toBe(0); expect(b.scale).toBeLessThan(0.3);
    let last = 2; for (let k = 0; k <= 1.001; k += 0.05) { const s = fadeStyle(k).scale; expect(s).toBeLessThanOrEqual(last + 1e-9); last = s; }
  });
});
describe('where the puffs are born', () => {
  const feet = { x: 4, z: 6 }, cam = { x: 8, z: 12 }, h = 1;
  const spots = poofSpots(feet, h, cam, POOF.perFigure, rnd);
  it('one ring of puffs, all within a body height of the figure, in front of it (toward the camera), starting smaller than they end', () => {
    expect(spots.length).toBe(POOF.perFigure);
    const tl = Math.hypot(cam.x - feet.x, cam.z - feet.z), tx = (cam.x - feet.x) / tl, tz = (cam.z - feet.z) / tl;
    for (const s of spots) {
      expect((s.x - feet.x) * tx + (s.z - feet.z) * tz).toBeGreaterThan(0.2 * h);
      expect(Math.hypot(s.x - feet.x, s.z - feet.z)).toBeLessThan(1.2 * h);
      expect(s.y).toBeGreaterThan(0); expect(s.y).toBeLessThan(1.1 * h * 1.0 + 0.01);
      expect(s.s1).toBeGreaterThan(s.s0); expect(s.life).toBeGreaterThan(poofTotalMs() / 1000);
    }
  });
  it('together they cover the figure from the camera: the puffs\' span across the view is at least the body\'s width', () => {
    const tl = Math.hypot(cam.x - feet.x, cam.z - feet.z), rx = -(cam.z - feet.z) / tl, rz = (cam.x - feet.x) / tl;
    const xs = spots.map((s) => (s.x - feet.x) * rx + (s.z - feet.z) * rz);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.5 * h);
    const ys = spots.map((s) => s.y); expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.5 * h);
  });
});
