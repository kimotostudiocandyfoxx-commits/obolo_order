import { GACHA_PALETTE, HOME_SHIPS, HOME_SHIP_SAILS, SHIP_SCENES, shipOfLook, shipSceneOf, type HomeWork, type ShipQuad } from "@obolo/shared";
import { castByKey, castOfWork, isCastPerson } from "@/lib/planetTemplate/castWorks";
import { glassLine, hsl } from "@/lib/talk/personaColor";
import type { QueueSong } from "./mercury";

/**
 * Client 2026-12-05 (水星の船, decided: sail-less, painted with the sea, the jacket as a round record): in Mercury's song
 * player every person sails their OWN ship scene — one picture per look: a sail-less ship already sitting in the night
 * sea with them painted in as a chibi DJing at its booth (Seedream Flash at look confirmation, packages/shared
 * mercuryShip.ts). The whole picture is the player's background; the song's jacket floats in the sky above the ship as
 * a round record (cut to a circle, spinning while the song plays) with a soft neon glow of the ship's light colour
 * behind it (SHIP_SCENES). The ship is chosen at random among the kept scenes, fixed per member and look. Until a
 * member's picture is painted their assigned scene is shown with nobody aboard — never a figure pasted on it, never
 * another person. Residents, KIMORIN⭐︎ and MIKIE⭐︎ have theirs painted once (design/cast/ship-sea, cast-*).
 *
 * The Mercury HOME keeps, for now, the ships of before (shipLookOf: a catalog ship on the green with a sail and the
 * jacket on it, shown empty for members) until the client picks the home pattern (design/cast/ship-home).
 */

export const SHIP_DIR = "/planets/mercury-ship";

/** a point on a ship's picture, as fractions of its width / height */
export type Pt = readonly [number, number];
/** a four-cornered patch on a ship's picture: top-left, top-right, bottom-right, bottom-left */
export type Quad = ShipQuad;

const DEFAULT_SAIL: Quad = [[0.36, 0.22], [0.64, 0.22], [0.64, 0.43], [0.36, 0.43]];

/**
 * the CSS matrix3d that lays a `size`×`size` px element (its top-left at the origin) onto `quad` (px): the projective
 * map of the unit square onto four points (Heckbert's square-to-quad), scaled for the element
 */
export function squareToQuad(quad: readonly (readonly [number, number])[], size = 1000): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  let g = 0;
  let h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  const k = 1 / size;
  // column-major 4×4: the element's (u, v) in px → (x, y)
  const m = [a * k, d * k, 0, g * k, b * k, e * k, 0, h * k, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((x) => +x.toFixed(9)).join(",")})`;
}

/** a number from a string, the same every time */
const hash = (s: string) => [...s].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * the residents' / KIMORIN's / MIKIE's own ships (a fitting kept catalog ship each, painted once with them DJing:
 * design/cast/mercury-cast-ships-map.json) and colours
 */
export const CAST_SHIPS: Readonly<Record<string, { ship: string; colour: string }>> = {
  kimorin: { ship: "08", colour: "#F5F5F5" },
  mikie: { ship: "16", colour: "#F28DB8" },
  monban: { ship: "20", colour: "#2B2B3A" },
  croco: { ship: "19", colour: "#3FA65B" },
  onimonk: { ship: "18", colour: "#E03A45" },
  freezy: { ship: "02", colour: "#6CC6EE" },
  kaiser: { ship: "08", colour: "#3FA65B" },
  bossg: { ship: "03", colour: "#2F5BD3" },
  longg: { ship: "12", colour: "#3FA65B" },
  hatg: { ship: "23", colour: "#F2C94C" },
  hipokin: { ship: "17", colour: "#7B52C7" },
  gari: { ship: "11", colour: "#F28DB8" },
  ebi: { ship: "01", colour: "#E03A45" },
  uni: { ship: "12", colour: "#F2C94C" },
  ika: { ship: "18", colour: "#EDEDED" },
  shari: { ship: "23", colour: "#F5EBD8" },
  kani: { ship: "14", colour: "#E03A45" },
  brother: { ship: "19", colour: "#C9773A" },
  sister: { ship: "16", colour: "#F28DB8" },
  sapon: { ship: "17", colour: "#F28A2E" },
};

export interface ShipLook {
  /** the catalog ship (its sail patch, and the empty ship while no picture is painted) */
  ship: string;
  /** the picture drawn: their own painted ship, else the catalog ship empty */
  src: string;
  /** whether `src` has them on it */
  painted: boolean;
  /** where the jacket goes */
  sail: Quad;
  /** their colour (#rrggbb, rich enough to read at night): a faint light of it on the water */
  colour: string;
}

/** a colour made rich and readable on the night sea: its hue kept, saturation and lightness brought into a band */
export function nightTint(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return glassLine(200);
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  // white / grey / black stay neutral, only kept out of the extremes
  if (s < 0.12) return hsl(h, s, Math.min(0.86, Math.max(0.3, l)));
  return hsl(h, Math.min(0.9, Math.max(0.55, s)), Math.min(0.64, Math.max(0.46, l)));
}

const hexOfColourId = (id: string | null | undefined) => (id ? GACHA_PALETTE.find((c) => c.id === id)?.hex ?? null : null);

export const catalogPicture = (ship: string) => `${SHIP_DIR}/catalog/cat-${ship}.webp`;
export const castShipPicture = (key: string) => `${SHIP_DIR}/cast/ship-${key}.webp`;
export const shipSail = (ship: string): Quad => HOME_SHIP_SAILS[ship] ?? DEFAULT_SAIL;

/** the cast member a person / work is (null for a member) */
function castKeyOf(personId: string, work?: Pick<HomeWork, "id" | "author"> | null): string | null {
  const c = (work ? castOfWork(work as HomeWork)?.cast : undefined) ?? (isCastPerson(personId) ? castByKey(personId.slice(5)) : undefined);
  const key = c?.key ?? (isCastPerson(personId) ? personId.slice(5) : null);
  return key && CAST_SHIPS[key] ? key : null;
}

/**
 * a person's ship: a resident's own painted one; a member's own painted picture of their look (the feed's author.ship),
 * else their assigned catalog ship empty; the colour from their day-2 answer, else their look's hue, else their id
 */
export function shipLookOf(personId: string, author: Pick<HomeWork["author"], "ship" | "shipColour"> | null | undefined, lookHue?: number | null, work?: Pick<HomeWork, "id" | "author"> | null): ShipLook {
  const cast = castKeyOf(personId, work);
  if (cast) {
    const c = CAST_SHIPS[cast];
    return { ship: c.ship, src: castShipPicture(cast), painted: true, sail: shipSail(c.ship), colour: nightTint(c.colour) };
  }
  // the home of now: the catalog ship of before, empty (a member's painted scene is not a cut-out)
  const ship = shipOfLook(personId, null, HOME_SHIPS);
  const hex = hexOfColourId(author?.shipColour);
  const colour = hex ? nightTint(hex) : lookHue != null ? hsl(lookHue, 0.7, 0.55) : hsl(hash(personId + ":c") % 360, 0.7, 0.55);
  return { ship, src: catalogPicture(ship), painted: false, sail: shipSail(ship), colour };
}

/** a person's ship scene in the song player */
export interface SceneLook {
  /** the kept scene */
  ship: string;
  /** the picture: their own painted scene, else the scene with nobody aboard */
  src: string;
  /** whether `src` has them on it */
  painted: boolean;
  /** where the record floats: centre x, centre y, diameter (fractions of the picture's width, height, width) */
  disc: readonly [number, number, number];
  /** the ship's light colour: the record's neon glow */
  glow: string;
}

/** the residents' / KIMORIN's / MIKIE's scenes (painted once with them DJing: design/cast/ship-sea cast-*) */
export const CAST_SCENES: Readonly<Record<string, string>> = {
  kimorin: "08",
  mikie: "16",
  monban: "09",
  croco: "19",
  onimonk: "22",
  freezy: "02",
  kaiser: "21",
  bossg: "07",
  longg: "12",
  hatg: "23",
  hipokin: "13",
  gari: "11",
  ebi: "01",
  uni: "06",
  ika: "18",
  shari: "17",
  kani: "14",
  brother: "04",
  sister: "10",
  sapon: "03",
};

export const scenePicture = (ship: string) => `${SHIP_DIR}/sea/sea-${ship}.jpg`;
export const castScenePicture = (key: string) => `${SHIP_DIR}/sea/cast-${key}.webp`;

/** a person's scene: a resident's own; a member's own painted scene of their look, else their assigned scene empty */
export function sceneOf(personId: string, author: Pick<HomeWork["author"], "ship"> | null | undefined, work?: Pick<HomeWork, "id" | "author"> | null): SceneLook {
  const c = (work ? castOfWork(work as HomeWork)?.cast : undefined) ?? (isCastPerson(personId) ? castByKey(personId.slice(5)) : undefined);
  const key = c?.key ?? (isCastPerson(personId) ? personId.slice(5) : null);
  if (key && CAST_SCENES[key]) {
    const ship = CAST_SCENES[key];
    return { ship, src: castScenePicture(key), painted: true, ...shipSceneOf(ship) };
  }
  const ship = author?.ship?.ship && SHIP_SCENES[author.ship.ship] ? author.ship.ship : shipOfLook(personId, null);
  const url = author?.ship?.ship === ship ? author.ship.url : null;
  return { ship, src: url ?? scenePicture(ship), painted: !!url, ...shipSceneOf(ship) };
}

/** the scene of a queued song (its maker's) */
export const sceneOfSong = (q: Pick<QueueSong, "work" | "maker">): SceneLook => sceneOf(q.maker.id, q.work.author, q.work);

/**
 * the box a 9:16 scene is drawn in to cover a w×h screen (centred; the overflow cut off), in px — the record's place
 * is a fraction of this box
 */
export function coverBox(w: number, h: number, ratio = 9 / 16): { left: number; top: number; width: number; height: number } {
  const width = Math.max(w, h * ratio);
  const height = width / ratio;
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}

/**
 * the ships shown: the middle one (at 0) and its neighbours peeking (at −1, +1) — the queue goes round, so with three
 * songs or more both sides have one; with two, only the next one (+1); with one, none
 */
export function shipsAround(i: number, n: number): { k: number; at: number }[] {
  if (n <= 0) return [];
  const wrap = (x: number) => ((x % n) + n) % n;
  if (n === 1) return [{ k: wrap(i), at: 0 }];
  if (n === 2) return [{ k: wrap(i), at: 0 }, { k: wrap(i + 1), at: 1 }];
  return [-1, 0, 1].map((at) => ({ k: wrap(i + at), at }));
}
