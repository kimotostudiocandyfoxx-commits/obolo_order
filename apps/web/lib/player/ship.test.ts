import type { HomeWork } from "@obolo/shared";
import { describe, expect, it } from "vitest";
import { djBox, djOf, nightTint, sailBottom, SHIP_LAYOUTS, shipLayout, shipLightsMask, shipLookOf, shipPicture, shipsAround, squareToQuad, SHIP_PLANETS } from "./ship";

const work = (id: string, author: Partial<HomeWork["author"]> = {}): HomeWork =>
  ({ id, kind: "planet_post", author: { id: author.id ?? "u1", name: "x", ...author }, rel: "stranger", text: "", url: null, flownAt: "2026-12-04T00:00:00Z" }) as HomeWork;

const hslOf = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  return { s, l };
};

describe("Mercury ships (client 2026-12-04, design 2): the ship of one's day-2 planet, tinted with one's colour", () => {
  it("a member's day-2 answers choose the ship and its colour", () => {
    const a = shipLookOf("u1", { shipPlanet: "saturn", shipColour: "pink" });
    expect(a.planet).toBe("saturn");
    expect(a.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(shipPicture(a.planet)).toBe("/planets/mercury-ship/ship-saturn.webp");
    expect(shipLightsMask(a.planet)).toBe("/planets/mercury-ship/ship-saturn-lights.webp");
    expect(shipLayout(a.planet).sail).toHaveLength(4);
  });
  it("not answered (or おまかせ): a stable ship, the colour from the look when known; a resident has a fixed one", () => {
    const x = shipLookOf("u9", null);
    expect(SHIP_PLANETS).toContain(x.planet);
    expect(shipLookOf("u9", null)).toEqual(x);
    expect(shipLookOf("u9", { shipPlanet: "pluto", shipColour: "omakase" }, 120).planet).toBe("pluto");
    expect(shipLookOf("cast-gari", null)).toEqual(shipLookOf("cast-gari", { shipPlanet: "mars", shipColour: "red" }));
    expect(shipLookOf("cast-gari", null).planet).toBe("venus");
  });
  it("a colour stays rich and readable at night; white and black stay neutral", () => {
    for (const c of ["#F2C94C", "#6CC6EE", "#2F5BD3", "#ffeeff"]) {
      const { s, l } = hslOf(nightTint(c));
      if (c !== "#ffeeff") expect(s).toBeGreaterThanOrEqual(0.5);
      expect(l).toBeGreaterThanOrEqual(0.29);
      expect(l).toBeLessThanOrEqual(0.87);
    }
    expect(hslOf(nightTint("#000000")).l).toBeGreaterThanOrEqual(0.29);
  });
  it("the DJ: a resident's own painted figure, a member's dj pose from the feed, never someone else's", () => {
    expect(djOf({ work: work("cast-gari-mercury", { id: "cast-gari" }), maker: { id: "cast-gari", name: "ガリみ♡", rel: "oshi" } })).toBe("/planets/mercury-ship/dj-gari.webp");
    expect(djOf({ work: work("w1", { dj: "https://m/pose-dj.png" }), maker: { id: "u1", name: "x", rel: "dachi" } })).toBe("https://m/pose-dj.png");
    expect(djOf({ work: work("w2"), maker: { id: "u2", name: "y", rel: "stranger" } })).toBeNull();
  });
  it("the jacket is warped onto the sail: the square's corners land on the sail patch's four corners", () => {
    const quad: [number, number][] = [[30, 40], [210, 55], [200, 240], [25, 215]];
    const m = squareToQuad(quad, 1000).match(/matrix3d\((.*)\)/)![1].split(",").map(Number);
    // apply the column-major matrix to (u, v, 0, 1)
    const at = (u: number, v: number) => {
      const x = m[0] * u + m[4] * v + m[12];
      const y = m[1] * u + m[5] * v + m[13];
      const w = m[3] * u + m[7] * v + m[15];
      return [x / w, y / w];
    };
    const corners = [at(0, 0), at(1000, 0), at(1000, 1000), at(0, 1000)];
    corners.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(quad[i][0], 2);
      expect(y).toBeCloseTo(quad[i][1], 2);
    });
  });
  it("every ship is measured, and its DJ never covers the jacket on its sail", () => {
    for (const p of SHIP_PLANETS) {
      const L = SHIP_LAYOUTS[p];
      expect(L, p).toBeDefined();
      expect(sailBottom(L.sail), p).toBeLessThanOrEqual(djBox(L.deck).top);
    }
  });
  it("the middle ship and its neighbours peeking (the queue goes round)", () => {
    expect(shipsAround(0, 1)).toEqual([{ k: 0, at: 0 }]);
    expect(shipsAround(1, 2)).toEqual([{ k: 1, at: 0 }, { k: 0, at: 1 }]);
    expect(shipsAround(0, 5)).toEqual([{ k: 4, at: -1 }, { k: 0, at: 0 }, { k: 1, at: 1 }]);
    expect(shipsAround(4, 5)).toEqual([{ k: 3, at: -1 }, { k: 4, at: 0 }, { k: 0, at: 1 }]);
    expect(shipsAround(0, 0)).toEqual([]);
  });
});
