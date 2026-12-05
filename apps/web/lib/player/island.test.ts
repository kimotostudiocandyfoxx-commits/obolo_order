import { describe, expect, it } from "vitest";
import { SHIP_SCENES } from "@obolo/shared";
import { ISLAND_DEFAULT, ISLAND_LAYOUTS, focusAfterDrag, islandBox, islandLayoutOf, islandPicture, isSwipeDown, pierFront, pierLength, pierPoint, recordAt, RECORD_STEP } from "./island";

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, ((a.y - b.y) * 16) / 9);

describe("the Mercury island page (client 2026-12-05, way (b))", () => {
  it("every kept ship has its island picture and its measured pier and water spot", () => {
    for (const k of Object.keys(SHIP_SCENES)) {
      expect(islandPicture(k)).toBe(`/planets/mercury-ship/island/island-${k}.webp`);
      const m = ISLAND_LAYOUTS[k];
      expect(m?.pier?.length, k).toBeGreaterThanOrEqual(3);
      expect(m?.dock, k).toBeDefined();
    }
    expect(islandPicture("99")).toBe("/planets/mercury-ship/island/island-11.webp");
  });
  it("the records stand ON the pier, one step apart along the boards; nearer boards give bigger records", () => {
    for (const k of Object.keys(ISLAND_LAYOUTS)) {
      const pier = islandLayoutOf(k).pier;
      const a = recordAt(0, pier);
      const b = recordAt(1, pier);
      // on the line
      const s0 = pierFront(pier);
      expect(near(a, pierPoint(pier, s0)), k).toBeLessThan(1e-6);
      // one step along the boards (straight distance at most the step)
      if (s0 + RECORD_STEP <= pierLength(pier)) expect(near(a, b), k).toBeLessThanOrEqual(RECORD_STEP + 1e-6);
      expect(a.opacity).toBe(1);
      // the front record stands near the middle of the screen
      expect(Math.abs(a.x - 0.5), k).toBeLessThan(0.3);
    }
    const lo = recordAt(0, [[0, 0.7], [1, 0.95]]);
    const far = recordAt(-1, [[0, 0.7], [1, 0.95]]);
    expect(lo.scale).toBeGreaterThan(far.scale);
  });
  it("records past the pier's ends or far out fade away", () => {
    expect(recordAt(20).opacity).toBe(0);
    expect(recordAt(-20).opacity).toBe(0);
  });
  it("a drag moves the front record by whole places, never past the ends", () => {
    expect(focusAfterDrag(2, -1, 6)).toBe(3);
    expect(focusAfterDrag(2, 0.4, 6)).toBe(2);
    expect(focusAfterDrag(0, 3, 6)).toBe(0);
    expect(focusAfterDrag(5, -4, 6)).toBe(5);
    expect(focusAfterDrag(0, 0, 0)).toBe(0);
  });
  it("the island covers a portrait screen and keeps its whole height in landscape", () => {
    const p = islandBox(390, 844);
    expect(p.width).toBeGreaterThanOrEqual(390);
    expect(p.height).toBeGreaterThanOrEqual(844);
    const l = islandBox(844, 390);
    expect(l.height).toBe(390);
    expect(l.left).toBeGreaterThan(0);
  });
  it("only a long, mostly downward swipe closes", () => {
    expect(isSwipeDown(10, 200, 844)).toBe(true);
    expect(isSwipeDown(150, 120, 844)).toBe(false);
    expect(isSwipeDown(0, 40, 844)).toBe(false);
  });
  it("an unmeasured ship gets the default layout", () => {
    expect(islandLayoutOf("99").pier).toEqual(ISLAND_DEFAULT.pier);
  });
});
