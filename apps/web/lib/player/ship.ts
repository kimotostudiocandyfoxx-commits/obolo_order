import { GACHA_PALETTE, GACHA_PLANET_IDS, type HomeWork } from "@obolo/shared";
import { castByKey, castOfWork, isCastPerson } from "@/lib/planetTemplate/castWorks";
import { glassLine, hsl } from "@/lib/talk/personaColor";
import type { QueueSong } from "./mercury";

/**
 * Client 2026-12-04 (水星, design 2): the songs as big ships side by side in the song player, and the same ships, small,
 * on the Mercury home. Each person sails their own ship: its design follows the favourite planet they answered on day 2
 * (one luxurious ship per planet — the planet only a small emblem on it, design/mercury-ship2-art-queue.json) and its
 * pearl hull is tinted with their favourite colour (the day-2 answer; else a colour from their look; residents fixed).
 * On the big square sail: the song's jacket, whole and square (M-R409); on the deck: the maker as a DJ (a detailed figure,
 * not the home's chibi) at a DJ booth whose record spins while the song plays. The pictures carry no person; the app
 * lays the jacket, the DJ, the booth and the record over them, and tints the hull through its mask (-tint.webp).
 */

export const SHIP_DIR = "/planets/mercury-ship";
/** the ship designs: one per day-2 planet (lookGacha GACHA_PLANET_IDS) */
export const SHIP_PLANETS: readonly string[] = GACHA_PLANET_IDS;

/** where things go on a ship's picture, as fractions of its width / height (measured on the painted ships) */
export interface ShipLayout {
  /** the square sail: its left, top and side (as a fraction of the picture's width) */
  sail: { x: number; y: number; w: number };
  /** the deck where the DJ stands: the middle of the booth's front edge (x, y) and the booth's width */
  deck: { x: number; y: number; w: number };
}

const DEFAULT_LAYOUT: ShipLayout = { sail: { x: 0.29, y: 0.12, w: 0.42 }, deck: { x: 0.5, y: 0.72, w: 0.46 } };
/** measured per ship (scripts/planet-home/mercury-sails.py prints them; Neptune's deck moved up by hand) */
export const SHIP_LAYOUTS: Readonly<Record<string, ShipLayout>> = {
  earth: { sail: { x: 0.318, y: 0.28, w: 0.344 }, deck: { x: 0.49, y: 0.725, w: 0.3 } },
  jupiter: { sail: { x: 0.382, y: 0.269, w: 0.277 }, deck: { x: 0.521, y: 0.691, w: 0.3 } },
  mars: { sail: { x: 0.31, y: 0.285, w: 0.309 }, deck: { x: 0.465, y: 0.735, w: 0.3 } },
  mercury: { sail: { x: 0.33, y: 0.37, w: 0.276 }, deck: { x: 0.468, y: 0.786, w: 0.3 } },
  neptune: { sail: { x: 0.356, y: 0.267, w: 0.367 }, deck: { x: 0.54, y: 0.688, w: 0.3 } },
  pluto: { sail: { x: 0.356, y: 0.218, w: 0.427 }, deck: { x: 0.57, y: 0.748, w: 0.3 } },
  saturn: { sail: { x: 0.426, y: 0.257, w: 0.364 }, deck: { x: 0.608, y: 0.727, w: 0.3 } },
  uranus: { sail: { x: 0.325, y: 0.258, w: 0.281 }, deck: { x: 0.465, y: 0.676, w: 0.3 } },
  venus: { sail: { x: 0.343, y: 0.218, w: 0.336 }, deck: { x: 0.512, y: 0.656, w: 0.3 } },
};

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
/** the hull's mask (white where the pearl paintwork is): the tint is laid through it */
export const shipTintMask = (planet: string) => `${SHIP_DIR}/ship-${planet}-tint.webp`;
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
