import { HOME_SHIPS, HOME_SHIP_SAILS, SHIP_CATALOG, SHIP_SCENES, shipOfLook, type HomeWork } from "@obolo/shared";
import { describe, expect, it } from "vitest";
import { CAST_SCENES, CAST_SHIPS, castScenePicture, castShipPicture, catalogPicture, coverBox, nightTint, sceneOf, sceneOfSong, scenePicture, shipLookOf, shipsAround, squareToQuad } from "./ship";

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

describe("Mercury ship scenes (client 2026-12-05, 水星の船): each person's own painted scene in the player", () => {
  it("a member's own painted scene of their look (the feed's author.ship), its record's place and glow", () => {
    const a = sceneOf("u1", { ship: { ship: "03", url: "https://m/ship.webp" } });
    expect(a).toMatchObject({ ship: "03", src: "https://m/ship.webp", painted: true, disc: SHIP_SCENES["03"].disc, glow: SHIP_SCENES["03"].glow });
  });
  it("not painted yet: the assigned scene with nobody aboard (never a pasted figure, never someone else)", () => {
    expect(sceneOf("u2", { ship: { ship: "11", url: null } })).toMatchObject({ ship: "11", src: scenePicture("11"), painted: false });
    const c = sceneOf("u9", null);
    expect(SHIP_CATALOG).toContain(c.ship);
    expect(c.ship).toBe(shipOfLook("u9", null));
    // a record of a ship no longer kept: the assigned scene instead
    expect(sceneOf("u9", { ship: { ship: "99", url: "https://m/x.webp" } }).src).toBe(scenePicture(c.ship));
  });
  it("a resident's / KIMORIN's / MIKIE's own painted scene, on a kept ship", () => {
    for (const [k, v] of Object.entries(CAST_SCENES)) expect(SHIP_CATALOG, k).toContain(v);
    expect(sceneOf("cast-gari", null)).toMatchObject({ ship: CAST_SCENES.gari, src: castScenePicture("gari"), painted: true });
    expect(sceneOfSong({ work: work("cast-gari-mercury", { id: "cast-gari" }), maker: { id: "cast-gari", name: "ガリみ♡", rel: "oshi" } }).src).toBe(castScenePicture("gari"));
  });
  it("the scene covers the screen: a 9:16 box, centred, at least as big as the screen", () => {
    const b = coverBox(390, 844);
    expect(b.width).toBeGreaterThanOrEqual(390);
    expect(b.height).toBeGreaterThanOrEqual(844);
    expect(b.width / b.height).toBeCloseTo(9 / 16, 6);
    expect(b.left).toBeCloseTo((390 - b.width) / 2, 6);
    expect(coverBox(900, 1600)).toEqual({ left: 0, top: 0, width: 900, height: 1600 });
  });
});

describe("the Mercury home (for now: the ships of before, until the client picks the home pattern)", () => {
  it("a member: their home catalog ship, empty (a painted scene is not a cut-out)", () => {
    const a = shipLookOf("u1", { ship: { ship: "03", url: "https://m/ship.webp" }, shipColour: "pink" });
    expect(HOME_SHIPS).toContain(a.ship);
    expect(a).toMatchObject({ src: catalogPicture(a.ship), painted: false, sail: HOME_SHIP_SAILS[a.ship] });
    expect(a.colour).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("a resident's own painted home ship", () => {
    for (const [k, v] of Object.entries(CAST_SHIPS)) expect(HOME_SHIPS, k).toContain(v.ship);
    expect(shipLookOf("cast-gari", null)).toMatchObject({ ship: "11", src: castShipPicture("gari"), painted: true });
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
