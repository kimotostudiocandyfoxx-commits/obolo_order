import { SHIP_CATALOG, SHIP_SCENES, shipOfLook, type HomeWork } from "@obolo/shared";
import { describe, expect, it } from "vitest";
import { CAST_DISC, CAST_SCENES, castMiniPicture, lightPicture, castScenePicture, coverBox, miniLookOf, miniPicture, sceneOf, sceneOfSong, scenePicture, shipsAround, squareToQuad } from "./ship";

const work = (id: string, author: Partial<HomeWork["author"]> = {}): HomeWork =>
  ({ id, kind: "planet_post", author: { id: author.id ?? "u1", name: "x", ...author }, rel: "stranger", text: "", url: null, flownAt: "2026-12-04T00:00:00Z" }) as HomeWork;

describe("Mercury ship scenes (client 2026-12-05, 水星の船): each person's own painted scene in the player", () => {
  it("a member's own painted scene of their look (the feed's author.ship), its record's place and glow", () => {
    const a = sceneOf("u1", { ship: { ship: "g03-sky", url: "https://m/ship.webp" } });
    expect(a).toMatchObject({ ship: "g03-sky", src: "https://m/ship.webp", painted: true, disc: SHIP_SCENES["g03-sky"].disc, glow: SHIP_SCENES["g03-sky"].glow });
  });
  it("client 2026-12-06 (the record covered a DJ's face): on their painted scene the record stays above their measured head", () => {
    const [, cy, d] = SHIP_SCENES["g01-red"].disc;
    const bottom = (x: readonly [number, number, number]) => x[1] + (x[2] / 2) * (9 / 16);
    // a head well below: the design's place
    expect(sceneOf("u1", { ship: { ship: "g01-red", url: "https://m/s.webp", head: 0.5 } }).disc).toEqual(SHIP_SCENES["g01-red"].disc);
    // a head right under the design's record: lifted (or made smaller) so its lower edge stays above the head
    const high = sceneOf("u1", { ship: { ship: "g01-red", url: "https://m/s.webp", head: cy + (d / 2) * (9 / 16) } }).disc;
    expect(bottom(high)).toBeLessThan(cy + (d / 2) * (9 / 16) - 0.02);
    // not painted (the empty scene): the head of another picture never moves it
    expect(sceneOf("u1", { ship: { ship: "g01-red", url: null, head: 0.3 } }).disc).toEqual(SHIP_SCENES["g01-red"].disc);
  });
  it("not painted yet: the assigned scene with nobody aboard (never a pasted figure, never someone else)", () => {
    expect(sceneOf("u2", { ship: { ship: "g11-red", url: null } })).toMatchObject({ ship: "g11-red", src: scenePicture("g11-red"), painted: false });
    const c = sceneOf("u9", null);
    expect(SHIP_CATALOG).toContain(c.ship);
    expect(c.ship).toBe(shipOfLook("u9", null));
    // a record of a ship no longer kept: the assigned scene instead
    expect(sceneOf("u9", { ship: { ship: "99", url: "https://m/x.webp" } }).src).toBe(scenePicture(c.ship));
    // client 2026-12-06: with no record yet, the ship is in the member's day-2 colour (the feed's shipColour)
    expect(sceneOf("u9", { ship: null, shipColour: "pink" }).ship).toMatch(/-pink$/);
    expect(miniLookOf("u9", { ship: null, mini: null, shipColour: "pink" }).ship).toBe(sceneOf("u9", { ship: null, shipColour: "pink" }).ship);
  });
  it("a resident's / KIMORIN's / MIKIE's own painted scene, on a kept ship", () => {
    for (const [k, v] of Object.entries(CAST_SCENES)) expect(SHIP_CATALOG, k).toContain(v);
    expect(sceneOf("cast-gari", null)).toMatchObject({ ship: CAST_SCENES.gari, src: castScenePicture("gari"), painted: true });
    // client 2026-12-06: いかチョロ's one-off protein-shaker ship keeps the record above his head (top 0.339)
    const ika = sceneOf("cast-ika", null);
    expect(ika.disc).toEqual(CAST_DISC.ika);
    expect(ika.disc[1] + (ika.disc[2] / 2) * (9 / 16)).toBeLessThanOrEqual(0.339 - 0.03);
    expect(ika.disc[1] - (ika.disc[2] / 2) * (9 / 16)).toBeGreaterThanOrEqual(0.08);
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

describe("the Mercury home's minis (client 2026-12-05): a cute deformed mini of the player ship with them DJing", () => {
  it("a member: their painted mini of their look, on the same ship as their player scene", () => {
    const a = miniLookOf("u1", { ship: { ship: "g03-sky", url: "https://m/ship.webp" }, mini: { ship: "g03-sky", url: "https://m/mini.webp" } });
    expect(a).toMatchObject({ ship: "g03-sky", src: "https://m/mini.webp", painted: true, colour: SHIP_SCENES["g03-sky"].glow });
  });
  it("not painted yet: the empty mini of their ship (never a pasted figure, never someone else)", () => {
    expect(miniLookOf("u2", { ship: { ship: "g11-red", url: "https://m/s.webp" }, mini: { ship: "g11-red", url: null } })).toMatchObject({ ship: "g11-red", src: miniPicture("g11-red"), painted: false });
    const c = miniLookOf("u9", null);
    expect(c).toMatchObject({ ship: shipOfLook("u9", null), src: miniPicture(shipOfLook("u9", null)), painted: false });
    // a mini of another ship than the player scene is not shown
    expect(miniLookOf("u3", { ship: { ship: "g11-red", url: null }, mini: { ship: "g03-sky", url: "https://m/x.webp" } })).toMatchObject({ ship: "g11-red", painted: false });
  });
  it("a resident's / KIMORIN's / MIKIE's own mini, on their player ship", () => {
    expect(miniLookOf("cast-gari", null)).toMatchObject({ ship: CAST_SCENES.gari, src: castMiniPicture("gari"), painted: true });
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

describe("audit M8: a far figure loads the lighter copy of a resident's picture", () => {
  it("only residents' rider and boat pictures, only far back", () => {
    expect(lightPicture("/planets/mars-rider/cast-gari.webp", true)).toBe("/planets/mars-rider/cast-gari-s.webp");
    expect(lightPicture("/planets/mercury-ship/mini/cast-kimorin.webp", true)).toBe("/planets/mercury-ship/mini/cast-kimorin-s.webp");
    expect(lightPicture("/planets/mars-rider/cast-gari.webp", false)).toBe("/planets/mars-rider/cast-gari.webp");
    expect(lightPicture("https://media.example/rider/abc.webp", true)).toBe("https://media.example/rider/abc.webp");
  });
});
