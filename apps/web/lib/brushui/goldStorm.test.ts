import { describe, expect, it } from 'vitest';
import type { BrushFrame } from '@/lib/brush/atlas';
import { DRAW_ON, GOLD_CLASSES, dabAt, planGoldStorm, stormWaves, toEdge } from './goldStorm';

const kinds = ['mid', 'dry', 'bold', 'thin', 'knife'] as const;
const frames: Record<string, BrushFrame> = {};
const byKind: Record<string, string[]> = {};
for (const k of kinds) {
  byKind[k] = [0, 1, 2].map((i) => {
    const n = `${k}-${i}`;
    frames[n] = { s: 0, x: 0, y: 0, w: 300, h: 60 + i * 20, kind: k };
    return n;
  });
}

const phone = { w: 393, h: 852, fx: 196, fy: 340, rx: 106, ry: 170, count: 2600, seed: 3 };

describe('the gold storm plan', () => {
  const plan = planGoldStorm(phone, frames, byKind);

  it('lays about the asked number of strokes, in every gold class', () => {
    expect(plan.dabs.length).toBeGreaterThan(phone.count * 0.9);
    for (let c = 0; c < GOLD_CLASSES.length; c++) expect(plan.dabs.some((d) => d.cls === c)).toBe(true);
  });

  it('never paints into the clear oval round the character', () => {
    for (const d of plan.dabs) {
      // the stroke's inner end (towards the focus)
      const ix = d.x - (d.dx * d.w) / 2 - phone.fx;
      const iy = d.y - (d.dy * d.w) / 2 - phone.fy;
      expect((ix * ix) / (phone.rx * phone.rx) + (iy * iy) / (phone.ry * phone.ry)).toBeGreaterThan(0.98);
    }
  });

  it('lays every stroke along its ray (focus lines), uniform scale only', () => {
    for (const d of plan.dabs.slice(0, 300)) {
      const ux = d.x - phone.fx;
      const uy = d.y - phone.fy;
      const l = Math.hypot(ux, uy);
      expect((ux * d.dx + uy * d.dy) / l).toBeGreaterThan(0.999);
      const f = frames[d.frame];
      expect(d.h / d.w).toBeCloseTo(f.h / f.w, 5);
    }
  });

  it('forms from the edge inward within the form time, the highlights last', () => {
    expect(Math.max(...plan.dabs.map((d) => d.tIn + DRAW_ON))).toBeLessThanOrEqual(plan.formed + 0.12);
    const mean = (c: number) => {
      const xs = plan.dabs.filter((d) => d.cls === c).map((d) => d.tIn);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    const spear = GOLD_CLASSES.findIndex((c) => c.spear);
    expect(mean(spear)).toBeGreaterThan(mean(0));
  });

  it('covers the far corners as well as the sides (per area)', () => {
    const inBox = (x0: number, y0: number, x1: number, y1: number) => plan.dabs.filter((d) => d.x >= x0 && d.x < x1 && d.y >= y0 && d.y < y1).length;
    const side = inBox(0, 300, 80, 380);
    const corner = inBox(0, 772, 80, 852);
    expect(corner).toBeGreaterThan(side * 0.4);
  });

  it('inside a band (bleed false) every stroke stops short of the box', () => {
    const band = planGoldStorm({ w: 500, h: 220, fx: 110, fy: 110, rx: 60, ry: 57, count: 900, seed: 5, bleed: false }, frames, byKind);
    for (const d of band.dabs) {
      const ox = d.x + (d.dx * d.w) / 2;
      const oy = d.y + (d.dy * d.w) / 2;
      expect(ox).toBeGreaterThan(-1);
      expect(ox).toBeLessThan(501);
      expect(oy).toBeGreaterThan(-1);
      expect(oy).toBeLessThan(221);
    }
  });

  it('is the same for the same seed', () => {
    const again = planGoldStorm(phone, frames, byKind);
    expect(again.dabs.slice(0, 50)).toEqual(plan.dabs.slice(0, 50));
  });
});

describe('waves and timing', () => {
  const plan = planGoldStorm(phone, frames, byKind);
  it('splits the plan into waves that cover it in order', () => {
    const w = stormWaves(plan);
    expect(w[0].from).toBe(0);
    expect(w[w.length - 1].to).toBe(plan.dabs.length);
    for (let i = 1; i < w.length; i++) expect(w[i].from).toBe(w[i - 1].to);
  });
  it('a stroke is drawn on, holds, then flies outward and fades in the break', () => {
    const d = plan.dabs[10];
    expect(dabAt(d, d.tIn - 0.01, Infinity).alpha).toBe(0);
    const held = dabAt(d, 2, Infinity);
    expect(held.grow).toBe(1);
    expect(held.x).toBeCloseTo(d.x, 6);
    const gone = dabAt(d, 3 + d.outDelay + 0.5, 3);
    expect(gone.alpha).toBe(0);
    expect((gone.x - d.x) * d.dx + (gone.y - d.y) * d.dy).toBeGreaterThan(0);
  });
  it('toEdge measures to the box', () => {
    expect(toEdge(10, 10, 1, 0, 100, 50)).toBe(90);
    expect(toEdge(10, 10, 0, -1, 100, 50)).toBe(10);
  });
});
