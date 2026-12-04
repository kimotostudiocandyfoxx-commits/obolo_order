import { GACHA_PALETTE, GACHA_PLANET_IDS, type HomeWork } from "@obolo/shared";
import { castByKey, castOfWork, isCastPerson } from "@/lib/planetTemplate/castWorks";
import { glassLine, hsl } from "@/lib/talk/personaColor";
import type { QueueSong } from "./mercury";

/**
 * Client 2026-12-04 (水星, design 2): the songs as big ships side by side in the song player, and the same ships, small,
 * on the Mercury home. Each person sails their own ship: its design follows the favourite planet they answered on day 2
 * (one luxurious ship per planet, natural wood and gold, painted once on the best model — the planet only a small
 * emblem on it, design/mercury-ship3-art-queue.json) and its lights glow in their favourite colour (the day-2 answer;
 * else a colour from their look; residents fixed) — client 2026-12-04: tinting the whole hull looked cheap, so only the
 * speaker portholes and lanterns take the colour (through -lights.webp), with a faint light of it on the water.
 * On the sail: the song's jacket, whole and square (M-R409), warped onto the sail's plane; on the deck: the maker as a DJ
 * (a detailed figure, not the home's chibi) at a DJ booth whose record spins while the song plays.
 */

export const SHIP_DIR = "/planets/mercury-ship";
/** the ship designs: one per day-2 planet (lookGacha GACHA_PLANET_IDS) */
export const SHIP_PLANETS: readonly string[] = GACHA_PLANET_IDS;

/** a point on a ship's picture, as fractions of its width / height */
export type Pt = readonly [number, number];
/** a four-cornered patch on a ship's picture: top-left, top-right, bottom-right, bottom-left */
export type Quad = readonly [Pt, Pt, Pt, Pt];

/** where things go on a ship's picture, as fractions of its width / height (measured on the painted ships) */
export interface ShipLayout {
  /**
   * the patch of the sail the square jacket is laid on, in the sail's plane: four corners measured on the painted sail
   * (scripts/planet-home/mercury-sails.py), already narrowed to a square on the sail when the sail is not square (the
   * rest of the sail shows around it) — the jacket is warped onto it, whole (never cropped, M-R409)
   */
  sail: Quad;
  /**
   * where the DJ stands: the middle of the booth's front edge (x, y), the booth's width, and the DJ figure's height —
   * set by hand per ship on its open stage beside the sail, so the figure is big and never covers the jacket
   */
  deck: { x: number; y: number; w: number; h: number };
}

const DEFAULT_LAYOUT: ShipLayout = { sail: [[0.3, 0.14], [0.7, 0.14], [0.7, 0.44], [0.3, 0.44]], deck: { x: 0.3, y: 0.66, w: 0.24, h: 0.28 } };
/** measured per ship (scripts/planet-home/mercury-sails.py prints them and draws them on a check picture) */
export const SHIP_LAYOUTS: Readonly<Record<string, ShipLayout>> = {
  earth: { sail: [[0.4514, 0.2939], [0.693, 0.2807], [0.6852, 0.4634], [0.4679, 0.4519]], deck: { x: 0.53, y: 0.665, w: 0.18, h: 0.17 } },
  mars: { sail: [[0.442, 0.2428], [0.7113, 0.2077], [0.6908, 0.4219], [0.4315, 0.4258]], deck: { x: 0.5, y: 0.66, w: 0.2, h: 0.2 } },
  neptune: { sail: [[0.4693, 0.2534], [0.7324, 0.2322], [0.7059, 0.4512], [0.4108, 0.4558]], deck: { x: 0.47, y: 0.69, w: 0.2, h: 0.2 } },
  mercury: { sail: [[0.3279, 0.2403], [0.5995, 0.268], [0.6064, 0.4458], [0.3842, 0.4213]], deck: { x: 0.5, y: 0.68, w: 0.2, h: 0.2 } },
  venus: { sail: [[0.3341, 0.1856], [0.6779, 0.1871], [0.6553, 0.4458], [0.3301, 0.4276]], deck: { x: 0.5, y: 0.68, w: 0.2, h: 0.2 } },
  jupiter: { sail: [[0.3751, 0.2537], [0.5912, 0.2869], [0.5898, 0.4458], [0.3785, 0.4181]], deck: { x: 0.5, y: 0.68, w: 0.2, h: 0.2 } },
  saturn: { sail: [[0.4216, 0.2269], [0.6886, 0.1992], [0.7177, 0.4258], [0.4248, 0.4216]], deck: { x: 0.5, y: 0.68, w: 0.2, h: 0.2 } },
  uranus: { sail: [[0.4125, 0.2286], [0.6875, 0.2136], [0.6591, 0.4258], [0.3941, 0.4186]], deck: { x: 0.5, y: 0.66, w: 0.2, h: 0.2 } },
  pluto: { sail: [[0.4222, 0.2971], [0.6757, 0.2726], [0.661, 0.4758], [0.4183, 0.4664]], deck: { x: 0.5, y: 0.71, w: 0.2, h: 0.2 } },
};

/** the sail patch's lowest point (a fraction of the picture's height): the DJ stays below it */
export const sailBottom = (q: Quad) => Math.max(q[2][1], q[3][1]);
/** the booth picture's height / width, and how much of the booth hides the DJ's lower body (from its top edge) */
export const BOOTH_ASPECT = 190 / 489;
export const BOOTH_HIDES = 0.55;
/** the booth's height and the DJ's top on a ship's picture (fractions of its height; the picture is 3:4) */
export function djBox(deck: ShipLayout["deck"]): { boothH: number; top: number } {
  const boothH = deck.w * BOOTH_ASPECT * 0.75;
  return { boothH, top: deck.y - boothH + boothH * BOOTH_HIDES - deck.h };
}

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

/** the residents' / KIMORIN's / MIKIE's own ships and colours (a fitting fixed choice each) */
export const CAST_SHIPS: Readonly<Record<string, { planet: string; colour: string }>> = {
  sapon: { planet: "neptune", colour: "#F28A2E" },
  gari: { planet: "venus", colour: "#F28DB8" },
  ebi: { planet: "mars", colour: "#E03A45" },
  uni: { planet: "saturn", colour: "#F2C94C" },
  ika: { planet: "uranus", colour: "#EDEDED" },
  shari: { planet: "earth", colour: "#F5EBD8" },
  kani: { planet: "neptune", colour: "#E03A45" },
  brother: { planet: "saturn", colour: "#C9773A" },
  sister: { planet: "saturn", colour: "#F28DB8" },
  kaiser: { planet: "jupiter", colour: "#3FA65B" },
  freezy: { planet: "mercury", colour: "#6CC6EE" },
  hipokin: { planet: "mars", colour: "#7B52C7" },
  bossg: { planet: "venus", colour: "#2F5BD3" },
  longg: { planet: "venus", colour: "#3FA65B" },
  hatg: { planet: "venus", colour: "#F2C94C" },
  croco: { planet: "pluto", colour: "#3FA65B" },
  onimonk: { planet: "neptune", colour: "#E03A45" },
  monban: { planet: "uranus", colour: "#2B2B3A" },
  kimorin: { planet: "earth", colour: "#F5F5F5" },
  mikie: { planet: "mars", colour: "#F28DB8" },
};

export interface ShipLook {
  /** the ship design (a day-2 planet id) */
  planet: string;
  /** the hull's tint (#rrggbb, rich enough to read at night) */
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
  // white / grey / black stay neutral (a pearl, silver or ink ship), only kept out of the extremes
  if (s < 0.12) return hsl(h, s, Math.min(0.86, Math.max(0.3, l)));
  return hsl(h, Math.min(0.9, Math.max(0.55, s)), Math.min(0.64, Math.max(0.46, l)));
}

const hexOfColourId = (id: string | null | undefined) => (id ? GACHA_PALETTE.find((c) => c.id === id)?.hex ?? null : null);

/**
 * a person's ship: a resident's fixed one; a member's day-2 planet and colour (おまかせ or not answered: the planet by
 * a stable hash of their id, the colour from their look `lookHue` when known, else from their id)
 */
export function shipLookOf(personId: string, author: Pick<HomeWork["author"], "shipPlanet" | "shipColour"> | null | undefined, lookHue?: number | null): ShipLook {
  const cast = isCastPerson(personId) ? CAST_SHIPS[personId.slice(5)] : undefined;
  if (cast) return { planet: cast.planet, colour: nightTint(cast.colour) };
  const planet = author?.shipPlanet && SHIP_PLANETS.includes(author.shipPlanet) ? author.shipPlanet : SHIP_PLANETS[hash(personId) % SHIP_PLANETS.length];
  const hex = hexOfColourId(author?.shipColour);
  const colour = hex ? nightTint(hex) : lookHue != null ? hsl(lookHue, 0.7, 0.55) : hsl(hash(personId + ":c") % 360, 0.7, 0.55);
  return { planet, colour };
}

export const shipPicture = (planet: string) => `${SHIP_DIR}/ship-${planet}.webp`;
/**
 * the ship's lights (its glowing speaker portholes and lanterns, not the sail): the person's colour is laid on them
 * through this mask (client 2026-12-04: the hull stays natural wood and gold — a tinted hull looked cheap)
 */
export const shipLightsMask = (planet: string) => `${SHIP_DIR}/ship-${planet}-lights.webp`;
export const shipLayout = (planet: string): ShipLayout => SHIP_LAYOUTS[planet] ?? DEFAULT_LAYOUT;
export const DJ_BOOTH = `${SHIP_DIR}/dj-booth.webp`;

/**
 * the maker's DJ figure: a resident's / KIMORIN's / MIKIE's own painted one; a member's 'dj' pose (the feed's author.dj:
 * else their 'dance' or 'cheer' pose, else their standee); none — the booth alone, never someone else's picture
 */
export function djOf(q: Pick<QueueSong, "work" | "maker">): string | null {
  const cast = castOfWork(q.work)?.cast ?? (isCastPerson(q.maker.id) ? castByKey(q.maker.id.slice(5)) : undefined);
  if (cast) return `${SHIP_DIR}/dj-${cast.key}.webp`;
  return q.work.author?.dj ?? null;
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

/** where the booth's platter is on its picture (its middle, and its width), fractions of the booth picture */
export const BOOTH_PLATTER = { x: 0.405, y: 0.17, w: 0.34 };
/** how flat the record looks on the platter (the booth is seen a little from above) */
export const BOOTH_TILT = 0.22;
