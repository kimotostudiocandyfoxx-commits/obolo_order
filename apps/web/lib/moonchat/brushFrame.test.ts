import { describe, expect, it } from 'vitest';
import { brushFrame, brushCacheSize } from './brushFrame';
import { tagOutline } from '@/lib/bluena/shelfStyle';

describe('brushFrame', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(brushFrame(7, 240, 60).fill).toBe(brushFrame(7, 240, 60).fill);
    expect(brushFrame(7, 240, 60).fill).not.toBe(brushFrame(8, 240, 60).fill);
  });
  it('is cached by size and seed', () => { const n = brushCacheSize(); brushFrame(11, 200, 50); brushFrame(11, 200, 50); expect(brushCacheSize()).toBe(n + 1); });
  it('the wobble stays within the amplitude of the box (inside the text padding)', () => {
    for (const [w, h] of [[120, 40], [300, 90], [260, 160]] as const) {
      const amp = 1.5;
      for (const [x, y] of tagOutline(5, w, h, Math.min(24, h / 2), amp, 7)) {
        expect(x).toBeGreaterThanOrEqual(-amp); expect(x).toBeLessThanOrEqual(w + amp);
        expect(y).toBeGreaterThanOrEqual(-amp); expect(y).toBeLessThanOrEqual(h + amp);
      }
    }
  });
  it('the stroke is one brush pass with a small gap, plus a thin dry pass', () => {
    const f = brushFrame(3, 240, 60);
    expect(f.fill.endsWith('Z')).toBe(true);
    expect(f.line.dash.split(' ').length).toBe(4);
    expect(f.dry.width).toBeLessThan(f.line.width);
  });
});
