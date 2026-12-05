import { describe, expect, it } from "vitest";
import { SHIP_SCENES } from "@obolo/shared";
import { ISLAND_DEFAULT, focusAfterDrag, islandBox, islandLayoutOf, islandPicture, isSwipeDown, recordAt, RECORD_STEP } from "./island";

describe("the Mercury island page (client 2026-12-05, way (b))", () => {
  it("every kept ship has its island picture; an unknown ship falls back to a painted one", () => {
    for (const k of Object.keys(SHIP_SCENES)) expect(islandPicture(k)).toBe(`/planets/mercury-ship/island/island-${k}.webp`);
    expect(islandPicture("99")).toBe("/planets/mercury-ship/island/island-11.webp");
  });
  it("the record in front stands in the middle of the pier; records further out stand higher, smaller, then fade", () => {
    const mid = recordAt(0);
    expect(mid).toEqual({ x: 0.5, y: ISLAND_DEFAULT.pier[0], scale: 1, opacity: 1 });
    const one = recordAt(1);
    expect(one.x).toBeCloseTo(0.5 + RECORD_STEP);
    expect(one.y).toBeLessThan(mid.y);
    expect(one.scale).toBeLessThan(1);
    expect(recordAt(-1).y).toBeCloseTo(one.y);
    expect(recordAt(3).opacity).toBe(0);
  });
  it("a drag moves the front record by whole places, never past the ends", () => {
    expect(focusAfterDrag(2, -RECORD_STEP, 6)).toBe(3);
    expect(focusAfterDrag(2, RECORD_STEP * 0.4, 6)).toBe(2);
    expect(focusAfterDrag(0, RECORD_STEP * 3, 6)).toBe(0);
    expect(focusAfterDrag(5, -RECORD_STEP * 4, 6)).toBe(5);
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
  it("a layout without measurements is the default", () => {
    expect(islandLayoutOf("01").disc).toEqual(ISLAND_DEFAULT.disc);
  });
});
