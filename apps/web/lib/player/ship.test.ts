import { SHIP_CATALOG, SHIP_SAILS, shipOfLook, type HomeWork } from "@obolo/shared";
import { describe, expect, it } from "vitest";
import { CAST_SHIPS, castShipPicture, catalogPicture, nightTint, shipLookOf, shipOfSong, shipsAround, squareToQuad } from "./ship";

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

describe("Mercury ships (client 2026-12-04, 水星の船): each person's own painted ship", () => {
  it("a member's own painted picture of their look (the feed's author.ship), its catalog ship's sail patch, their colour", () => {
    const a = shipLookOf("u1", { ship: { ship: "03", url: "https://m/ship.webp" }, shipColour: "pink" });
    expect(a).toMatchObject({ ship: "03", src: "https://m/ship.webp", painted: true, sail: SHIP_SAILS["03"] });
    expect(a.colour).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("not painted yet: the assigned catalog ship, empty (never a pasted figure, never someone else)", () => {
    const b = shipLookOf("u2", { ship: { ship: "11", url: null } });
    expect(b).toMatchObject({ ship: "11", src: catalogPicture("11"), painted: false });
    const c = shipLookOf("u9", null);
    expect(SHIP_CATALOG).toContain(c.ship);
    expect(c.ship).toBe(shipOfLook("u9", null));
    expect(c.src).toBe(catalogPicture(c.ship));
    expect(shipLookOf("u9", null)).toEqual(c);
  });
  it("a resident's / KIMORIN's / MIKIE's own painted ship, on a kept catalog ship", () => {
    for (const [k, v] of Object.entries(CAST_SHIPS)) expect(SHIP_CATALOG, k).toContain(v.ship);
    expect(shipLookOf("cast-gari", null)).toMatchObject({ ship: "11", src: castShipPicture("gari"), painted: true });
    expect(shipOfSong({ work: work("cast-gari-mercury", { id: "cast-gari" }), maker: { id: "cast-gari", name: "ガリみ♡", rel: "oshi" } }).src).toBe(castShipPicture("gari"));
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
  it("the middle ship and its neighbours peeking (the queue goes round)", () => {
    expect(shipsAround(0, 1)).toEqual([{ k: 0, at: 0 }]);
    expect(shipsAround(1, 2)).toEqual([{ k: 1, at: 0 }, { k: 0, at: 1 }]);
    expect(shipsAround(0, 5)).toEqual([{ k: 4, at: -1 }, { k: 0, at: 0 }, { k: 1, at: 1 }]);
    expect(shipsAround(4, 5)).toEqual([{ k: 3, at: -1 }, { k: 4, at: 0 }, { k: 0, at: 1 }]);
    expect(shipsAround(0, 0)).toEqual([]);
  });
});
