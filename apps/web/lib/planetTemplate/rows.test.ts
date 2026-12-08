import { describe, expect, it } from 'vitest';
import { clearArea, figScale, ROW_SPOTS, ROW_SPOTS_LAND, rowBox, rowSizeAt } from './rows';
import { ALL_SCREENS, batiBox, stageSize, uiScale } from './viewport';

type Box = { l: number; r: number; t: number; b: number };
/** how far a figure drifts and bobs on its spot (px) — the boxes are grown by it */
const SWAY = 7;
const grow = (a: Box, m = SWAY): Box => ({ l: a.l - m, r: a.r + m, t: a.t - m, b: a.b + m });
const hits = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

describe('client 2026-12-06: the drifting homes on every phone shape (Mars rules)', () => {
  it('three rows, a strong depth step, upright and sideways', () => {
    for (const all of [ROW_SPOTS, ROW_SPOTS_LAND]) {
      expect(all.length).toBe(7);
      expect(all.map((s) => s[3]).filter((r) => r === 0)).toHaveLength(3);
      const size = (r: number) => all.filter((s) => s[3] === r)[0][2];
      expect(size(1) / size(0)).toBeGreaterThan(1.2);
      expect(size(2) / size(1)).toBeGreaterThan(1.15);
    }
  });

  it('a big screen shows big figures (an iPad ≈ 1.7× a phone), a small one keeps them readable', () => {
    expect(figScale(390, 844)).toBeCloseTo(1, 1);
    expect(figScale(1024, 1366)).toBeGreaterThan(1.6);
    expect(figScale(1366, 1024)).toBeGreaterThan(1.8);
    expect(figScale(360, 640)).toBeGreaterThanOrEqual(0.8);
    expect(uiScale(1024, 1366)).toBeGreaterThan(1.3);
  });

  for (const [name, SW, SH] of ALL_SCREENS) {
    const { W, H } = stageSize(SW, SH);
    it(`${name} ${W}×${H}: no nearer figure covers a farther face or name, no name covers a face, nothing cut`, () => {
      const boxes = Array.from({ length: (W > H ? ROW_SPOTS_LAND : ROW_SPOTS).length }, (_, i) => rowBox(i, W, H));
      const clear = clearArea(W, H);
      for (const [i, a] of boxes.entries()) {
        // the face under the top bar, the name over the home indicator, both on the screen
        expect(a.face.t - SWAY, `${i} face under the top bar`).toBeGreaterThanOrEqual(clear.top);
        expect(a.name.b + SWAY, `${i} name over the bottom`).toBeLessThanOrEqual(clear.bottom);
        // audit H6: the whole picture (a Neptune bubble fills it) and its drift stay on the screen
        expect(a.pic.l - SWAY, `${i} picture left`).toBeGreaterThanOrEqual(0);
        expect(a.pic.r + SWAY, `${i} picture right`).toBeLessThanOrEqual(W);
        expect(a.face.l, `${i} face left`).toBeGreaterThanOrEqual(0);
        expect(a.face.r, `${i} face right`).toBeLessThanOrEqual(W);
        expect(a.name.l, `${i} name left`).toBeGreaterThanOrEqual(2);
        expect(a.name.r, `${i} name right`).toBeLessThanOrEqual(W - 2);
        // client 2026-12-07: the {bati} button's corner is kept clear of every figure and name
        const bati = batiBox(W, H);
        expect(hits(grow(a), bati), `${i} figure under the bati button`).toBe(false);
        expect(hits(grow(a.name, 2), bati), `${i} name under the bati button`).toBe(false);
        for (const [j, b] of boxes.entries()) {
          if (i === j) continue;
          // the names are on their own top layer: one never covers another's face, nor another name
          expect(hits(grow(a.name, 2), grow(b.face)), `name ${i} over face ${j}`).toBe(false);
          if (i < j) expect(hits(grow(a.name, 2), grow(b.name, 2)), `names ${i} ${j}`).toBe(false);
          // a nearer one (or one beside it in the same row) never covers a face
          if (a.row >= b.row) expect(hits(grow(a), grow(b.face)), `${i} over face ${j}`).toBe(false);
        }
      }
    });
  }

  it('a figure dropped lower is bigger and nearer', () => {
    const hi = rowSizeAt(0.5, 390, 844);
    const lo = rowSizeAt(0.88, 390, 844);
    expect(lo.size).toBeGreaterThan(hi.size);
    expect(hi.row).toBe(0);
    expect(lo.row).toBe(2);
  });
});
