import { describe, expect, it } from 'vitest';
import { AZ_SPAN, DOME_STYLES, DOME_THEMES, angToPx, angToUv, constellation, dirToAng, domeStyleFrom, quiltRows } from './domeThemes';

describe('dome themes', () => {
  it('five themes, selectable by ?domestyle=1..5, every token set complete', () => {
    expect(DOME_STYLES).toEqual([1, 2, 3, 4, 5]); expect([domeStyleFrom('1'), domeStyleFrom('5'), domeStyleFrom('0'), domeStyleFrom('6'), domeStyleFrom(null), domeStyleFrom('x')]).toEqual([1, 5, null, null, null, null]);
    for (const id of DOME_STYLES) { const t = DOME_THEMES[id]; expect(t.id).toBe(id); expect(t.name.length).toBeGreaterThan(5); expect(t.nameJa.length).toBeGreaterThan(3); expect(t.label.ink).toMatch(/^#/); expect(t.vignette).toBeLessThanOrEqual(0.4); expect(t.base.r).toBeGreaterThan(0); }
    expect(DOME_THEMES[5].ring.gold).toBeNull(); expect(DOME_THEMES[1].ring.gold).not.toBeNull();
  });
  it('view angles map to the texture (clamped; the gaze is the middle), and a direction maps back to angles', () => {
    expect(angToUv(0, 41).u).toBeCloseTo(0.5); expect(angToUv(-AZ_SPAN, 0).u).toBe(0); expect(angToUv(500, 500).v).toBe(1); expect(angToUv(0, -100).v).toBe(0);
    const p = angToPx(0, 90, 2048, 1024); expect(p.y).toBe(0); expect(p.x).toBe(1024);
    const a = dirToAng({ x: 0, y: 1, z: 1 }, 0); expect(a.az).toBeCloseTo(0); expect(a.el).toBeCloseTo(45);
    expect(dirToAng({ x: 1, y: 0, z: 0 }, Math.PI / 2).az).toBeCloseTo(0); expect(Math.abs(dirToAng({ x: 0, y: 0, z: -1 }, 0).az)).toBeCloseTo(180);
  });
  it('the quilt: rows from the zenith to the horizon, the cells shrink toward the horizon', () => {
    const rows = quiltRows(); expect(rows.length).toBeGreaterThan(6); expect(rows[0].el).toBeGreaterThan(rows.at(-1)!.el); expect(rows[0].h).toBeGreaterThan(rows.at(-1)!.h);
    for (const r of rows) { expect(r.wAz).toBeGreaterThan(r.h * 0.9); }
  });
  it('the constellation is seeded, stays in the view, and joins only near stars', () => {
    const a = constellation(3), b = constellation(3), c = constellation(4); expect(a).toEqual(b); expect(a.stars).not.toEqual(c.stars);
    for (const s of a.stars) { expect(Math.abs(s.az)).toBeLessThanOrEqual(95); expect(s.el).toBeGreaterThan(5); expect(s.el).toBeLessThan(90); }
    expect(a.lines.length).toBeGreaterThan(40); for (const [i, j] of a.lines) expect(i).toBeLessThan(j);
  });
});
