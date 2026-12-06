import { describe, expect, it } from "vitest";
import { SHIP_SCENES, shipParts } from "@obolo/shared";
import { ISLAND_DEFAULT, ISLAND_LAYOUTS, focusAfterDrag, islandBackLabel, islandBox, islandLabel, islandLayoutOf, islandZoom, islandPicture, isSwipeDown, pierFront, pierLength, pierPoint, recordAt, RECORD_STEP } from "./island";

describe("island navigation (client 2026-12-06)", () => {
  it("names the player's island button after the maker, your own as じぶん", () => {
    expect(islandLabel({ name: "MIKIE⭐︎DRILL", rel: "stranger" })).toBe("MIKIE⭐︎DRILLの島へ行く");
    expect(islandLabel({ name: "ねお", rel: "own" })).toBe("じぶんの島へ行く");
  });
  it("writes where ← goes", () => {
    expect(islandBackLabel("home", false)).toBe("← 水星の海へ");
    expect(islandBackLabel("home", true)).toBe("← 島にもどる");
    expect(islandBackLabel("player", false)).toBe("← 船にもどる");
    expect(islandBackLabel("player", true)).toBe("← 船にもどる");
  });
});

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, ((a.y - b.y) * 16) / 9);

describe("the Mercury island page (client 2026-12-05, way (b))", () => {
  it("every kept ship has its island picture and its measured pier and water spot", () => {
    for (const k of Object.keys(SHIP_SCENES)) {
      expect(islandPicture(k)).toBe(`/planets/mercury-ship/island/island-${k}.webp`);
      const m = ISLAND_LAYOUTS[shipParts(k)!.design];
      expect(m?.pier?.length, k).toBeGreaterThanOrEqual(3);
      expect(m?.dock, k).toBeDefined();
    }
    expect(islandPicture("99")).toBe("/planets/mercury-ship/island/island-g01-red.webp");
    expect(islandLayoutOf("g04-sky")).toEqual(islandLayoutOf("g04-red"));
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
  it("the island covers a portrait screen; in landscape it is large on the left, the panel on the right", () => {
    const p = islandBox(390, 844);
    expect(p.width).toBeGreaterThanOrEqual(390);
    expect(p.height).toBeGreaterThanOrEqual(844);
    const l = islandBox(844, 390);
    expect(l.left).toBe(0);
    expect(l.height).toBeGreaterThan(390);
    expect(l.width).toBeGreaterThan(844 * 0.33);
    expect(l.width).toBeLessThanOrEqual(844 * 0.62);
    // the island's middle (the record) and the pier's front are on screen
    expect(l.top + 0.36 * l.height).toBeGreaterThan(0);
    expect(l.top + 0.8 * l.height).toBeLessThan(390);
  });
  it("the camera moves in on the playing record and the picture still covers the screen", () => {
    const box = islandBox(390, 844);
    const z = islandZoom({ cx: 195, cy: box.top + 0.36 * box.height, disc: 0.4 * box.width, target: { x: 195, y: 280, d: 300 }, box, w: 390, h: 844 });
    expect(z.scale).toBeGreaterThan(1.5);
    expect(z.x + z.scale * box.left).toBeLessThanOrEqual(0.001);
    expect(z.x + z.scale * (box.left + box.width)).toBeGreaterThanOrEqual(390 - 0.001);
    expect(z.y + z.scale * box.top).toBeLessThanOrEqual(0.001);
    expect(z.y + z.scale * (box.top + box.height)).toBeGreaterThanOrEqual(844 - 0.001);
    expect(islandZoom({ cx: 0, cy: 0, disc: 400, target: { x: 0, y: 0, d: 100 }, box, w: 390, h: 844 }).scale).toBe(1);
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
