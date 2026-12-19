import { describe, expect, it } from 'vitest';
import { counterOpenness } from './counters';

// a square ring (a counter in the middle): 40 x 40, the ring 8 px thick, the hole 24 x 24
const W = 40, ring = (grow: number) => { const a = new Uint8Array(W * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const d = Math.max(Math.abs(x - 19.5), Math.abs(y - 19.5)); if (d < 20 && d > 12 - grow) a[y * W + x] = 1; } return a; };
describe('counterOpenness', () => {
  it('is 1 when the final render keeps the hole light', () => {
    const ref = ring(0), light = ref.map((v) => 1 - v);
    expect(counterOpenness(ref, light, W, W, 12).openness).toBeGreaterThan(0.95);
  });
  it('drops when an outline grows into the hole', () => {
    const ref = ring(0), filled = ring(5), light = filled.map((v) => 1 - v);
    const r = counterOpenness(ref, light, W, W, 12);
    expect(r.counters).toBeGreaterThan(100);
    expect(r.openness).toBeLessThan(0.8);
  });
});
