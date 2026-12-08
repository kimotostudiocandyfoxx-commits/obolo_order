import { describe, expect, it } from "vitest";
import { SHIP_WL, probeScene, sceneBox } from "./paradeScene";

/** a w×h RGBA picture: a dark night sky, with `paint` setting some pixels */
function pic(
  w: number,
  h: number,
  paint: (x: number, y: number) => [number, number, number] | null,
) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = paint(x, y) ?? [10, 16, 40];
      const i = (y * w + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  return d;
}

describe("sceneBox", () => {
  it("covers an upright screen with the 9:16 scene, centred", () => {
    const b = sceneBox(390, 844, false);
    expect(b.height).toBeCloseTo(844, 0);
    expect(b.width).toBeCloseTo((844 * 9) / 16, 0);
    expect(b.left).toBeLessThan(0);
    expect(b.left + b.width).toBeGreaterThan(390);
  });
  it("stands in the middle of a wide screen, a little taller than it", () => {
    const b = sceneBox(1180, 820, true);
    expect(b.left).toBeGreaterThan(0);
    expect(b.left + b.width / 2).toBeCloseTo(590, 0);
    expect(b.height).toBeGreaterThan(820);
  });
  it("on a phone turned sideways the ship fills the height", () => {
    const b = sceneBox(844, 390, true);
    const shipTop = b.top + 0.15 * b.height;
    const water = b.top + SHIP_WL * b.height;
    expect(shipTop).toBeGreaterThan(-10);
    expect(water).toBeLessThan(390);
    expect(water - shipTop).toBeGreaterThan(390 * 0.75);
  });
});

describe("probeScene", () => {
  const w = 72;
  const h = 128;
  it("finds the moon (the pale blob in the sky) and the ship lights, not the moon as a light", () => {
    const d = pic(w, h, (x, y) => {
      if (Math.hypot(x - 58, y - 12) < 5) return [240, 240, 225];
      if (Math.hypot(x - 36, y - 30) < 1.2) return [255, 200, 120];
      if (Math.hypot(x - 24, y - 60) < 1.2) return [255, 150, 210];
      return null;
    });
    const p = probeScene(d, w, h);
    expect(p.moon).not.toBeNull();
    expect(p.moon!.x).toBeCloseTo(58.5 / w, 1);
    expect(p.moon!.y).toBeCloseTo(12.5 / h, 1);
    expect(p.spots.length).toBeGreaterThanOrEqual(2);
    expect(p.spots.every((s) => s.y > 0.15)).toBe(true);
    // the highest light is a mast tip
    const top = [...p.spots].sort((a, b) => a.y - b.y)[0];
    expect(top.top).toBe(true);
  });
  it("a sky with no moon gives none; the lights are spaced out and capped", () => {
    const d = pic(w, h, (x, y) =>
      y > 20 && y < 90 && x > 10 && x < 62 && x % 3 === 0 && y % 3 === 0
        ? [255, 210, 140]
        : null,
    );
    const p = probeScene(d, w, h, 10);
    expect(p.moon).toBeNull();
    expect(p.spots.length).toBeLessThanOrEqual(10);
    for (let i = 0; i < p.spots.length; i++)
      for (let j = i + 1; j < p.spots.length; j++)
        expect(
          Math.hypot(
            (p.spots[i].x - p.spots[j].x) * w,
            (p.spots[i].y - p.spots[j].y) * h,
          ),
        ).toBeGreaterThanOrEqual(w * 0.07 - 1e-6);
  });
});
