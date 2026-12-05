import { describe, expect, it } from "vitest";
import { dragOutcome, easeOut, rubber, slideAt, trackSlots } from "./shipTrack";

describe("the ships' track (client 2026-12-05: smooth swipes)", () => {
  it("keeps the middle song, its neighbours and ±2 for preloading — a straight line (what was played, then the next pick)", () => {
    expect(trackSlots(0, 1)).toEqual([{ k: 0, at: 0 }]);
    expect(trackSlots(0, 2)).toEqual([{ k: 0, at: 0 }, { k: 1, at: 1 }]);
    expect(trackSlots(0, 3).map((s) => s.at)).toEqual([0, 1, 2]);
    expect(trackSlots(4, 6)).toEqual([
      { k: 2, at: -2 },
      { k: 3, at: -1 },
      { k: 4, at: 0 },
      { k: 5, at: 1 },
    ]);
  });
  it("a slide at rest: the middle one bright and on top, its neighbours shaded with their records faded", () => {
    const mid = slideAt(0, 0, 360);
    const next = slideAt(1, 0, 360);
    expect(mid).toMatchObject({ x: 0, shade: 0, recordAlpha: 1, recordScale: 1 });
    expect(next.x).toBe(360);
    expect(next.shade).toBeCloseTo(0.5);
    expect(next.z).toBeLessThan(mid.z);
    // dragged halfway: the next one is half lit
    expect(slideAt(1, -180, 360).shade).toBeCloseTo(0.25);
    // depth: the picture lags its scene, the record leads it
    const s = slideAt(0, -100, 360);
    expect(s.image).toBeGreaterThan(0);
    expect(s.record).toBeLessThan(0);
  });
  it("a let-go moves on when far enough or fast enough, never past the end", () => {
    expect(dragOutcome(-120, 0, 390, true, true)).toBe(1);
    expect(dragOutcome(120, 0, 390, true, true)).toBe(-1);
    expect(dragOutcome(-40, 0, 390, true, true)).toBe(0);
    expect(dragOutcome(-40, -0.8, 390, true, true)).toBe(1);
    expect(dragOutcome(-120, 0, 390, false, true)).toBe(0);
    expect(dragOutcome(120, 0, 390, true, false)).toBe(0);
  });
  it("the soft wall and the easing", () => {
    expect(Math.abs(rubber(300, 390))).toBeLessThan(80);
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
  });
});
