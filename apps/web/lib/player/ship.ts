import { GACHA_PALETTE, SHIP_SAILS, shipOfLook, type HomeWork, type ShipQuad } from "@obolo/shared";
import { castByKey, castOfWork, isCastPerson } from "@/lib/planetTemplate/castWorks";
import { glassLine, hsl } from "@/lib/talk/personaColor";
import type { QueueSong } from "./mercury";

/**
 * Client 2026-12-04 (水星の船): every person sails their OWN ship in Mercury's song player (big, side by side) and on the
 * Mercury home (small) — one picture per look: a ship of the catalog with them painted in as a chibi DJing at its booth
 * (Seedream Flash at look confirmation, packages/shared mercuryShip.ts; a figure composited onto a ship looked pasted
 * on). The ship is chosen at random among the kept catalog ships, fixed per member and look. Until a member's picture is
 * painted (members of before, or every try failed) their assigned catalog ship is shown empty — never a figure pasted
 * on it, never another person. Residents, KIMORIN⭐︎ and MIKIE⭐︎ have theirs painted once (design/cast/mercury-cast-ships).
 * On the sail: the song's jacket, whole and square (M-R409), warped onto the sail patch measured on the catalog ship
 * (SHIP_SAILS; the painter keeps the ship's framing, the check after painting keeps the patch blank); a faint light of
 * the person's colour on the water.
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
export const shipSail = (ship: string): Quad => SHIP_SAILS[ship] ?? DEFAULT_SAIL;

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
  const ship = author?.ship?.ship && SHIP_SAILS[author.ship.ship] ? author.ship.ship : shipOfLook(personId, null);
  const url = author?.ship?.ship === ship ? author.ship.url : null;
  const hex = hexOfColourId(author?.shipColour);
  const colour = hex ? nightTint(hex) : lookHue != null ? hsl(lookHue, 0.7, 0.55) : hsl(hash(personId + ":c") % 360, 0.7, 0.55);
  return { ship, src: url ?? catalogPicture(ship), painted: !!url, sail: shipSail(ship), colour };
}

/** the ship of a queued song (its maker's) */
export const shipOfSong = (q: Pick<QueueSong, "work" | "maker">): ShipLook => shipLookOf(q.maker.id, q.work.author, null, q.work);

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
