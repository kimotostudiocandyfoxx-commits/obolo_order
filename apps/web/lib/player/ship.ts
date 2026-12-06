import { SHIP_SCENES, discAboveHead, SPECIAL_BOATS, layerEmptyPath, shipOfLook, shipSceneOf, type HomeWork, type ShipQuad } from "@obolo/shared";
import { castByKey, castOfWork, isCastPerson } from "@/lib/planetTemplate/castWorks";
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
 * The Mercury HOME (client 2026-12-05, decided) shows each person's MINI: a cute deformed version of their player ship
 * with them DJing at its booth (miniLookOf; until painted, the empty mini of their ship — never a pasted figure).
 */

export const SHIP_DIR = "/planets/mercury-ship";

/** a point on a ship's picture, as fractions of its width / height */
export type Pt = readonly [number, number];
/** a four-cornered patch on a ship's picture: top-left, top-right, bottom-right, bottom-left */
export type Quad = ShipQuad;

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

/**
 * the residents' / KIMORIN's / MIKIE's / MISAKO's ships (client 2026-12-06: each a fixed design in their own colour,
 * painted once with them DJing — design/cast/merc-gpt cast-*, cmini-*)
 */
export const CAST_SCENES: Readonly<Record<string, string>> = {
  kimorin: "g01-red",
  mikie: "g09-pink",
  misako: "g10-black",
  monban: "g11-purple",
  croco: "g05-purple",
  onimonk: "g02-sky",
  freezy: "g12-purple",
  kaiser: "g05-white",
  bossg: "g03-yellow",
  longg: "g07-orange",
  hatg: "g08-yellow",
  hipokin: "g04-blue",
  gari: "g06-pink",
  ebi: "g01-orange",
  uni: "g12-yellow",
  ika: "g04-sky",
  shari: "g06-white",
  kani: "g09-red",
  brother: "g08-red",
  sister: "g12-sky",
  sapon: "g09-orange",
};

/**
 * a resident whose ship is a one-off of their own (not the design's hull), so the record has its own place: いかチョロ's
 * protein-shaker ship (client 2026-12-06: the gag character's ship clearly unlike the other sushi-mon's; his head top
 * measured at 0.339 of the scene, the record's lower edge kept 0.03 above it)
 */
export const CAST_DISC: Readonly<Record<string, readonly [number, number, number]>> = {
  ika: [0.5, 0.2, 0.38],
};

export const scenePicture = (ship: string) => `${SHIP_DIR}/sea/sea-${ship}.jpg`;
export const castScenePicture = (key: string) => `${SHIP_DIR}/sea/cast-${key}.webp`;

/** a person's scene: a resident's own; a member's own painted scene of their look, else their assigned scene empty */
export function sceneOf(personId: string, author: (Pick<HomeWork["author"], "ship"> & { shipColour?: string | null }) | null | undefined, work?: Pick<HomeWork, "id" | "author"> | null): SceneLook {
  const c = (work ? castOfWork(work as HomeWork)?.cast : undefined) ?? (isCastPerson(personId) ? castByKey(personId.slice(5)) : undefined);
  const key = c?.key ?? (isCastPerson(personId) ? personId.slice(5) : null);
  if (key && CAST_SCENES[key]) {
    const ship = CAST_SCENES[key];
    const sc = shipSceneOf(ship);
    return { ship, src: castScenePicture(key), painted: true, ...sc, disc: CAST_DISC[key] ?? sc.disc };
  }
  const ship = author?.ship?.ship && SHIP_SCENES[author.ship.ship] ? author.ship.ship : shipOfLook(personId, null, author?.shipColour);
  const url = author?.ship?.ship === ship ? author.ship.url : null;
  const sc = shipSceneOf(ship);
  // client 2026-12-06 (the record covered a DJ's face): on their own painted scene the record stays above their measured head
  return { ship, src: url ?? scenePicture(ship), painted: !!url, ...sc, disc: url ? discAboveHead(sc.disc, author?.ship?.head) : sc.disc };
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

/** a person's boat on the Mercury home (client 2026-12-05) */
export interface MiniLook {
  /** the player ship whose mini it is */
  ship: string;
  /** their painted mini (them DJing, cut out), else the empty mini of the ship */
  src: string;
  painted: boolean;
  /** the ship's light colour: a soft glow on the water under it */
  colour: string;
}

/** the empty angled boat of a ship (client 2026-12-06: the layered minis), shown until a member's own is baked */
export const miniPicture = (ship: string) => layerEmptyPath(ship);
export const castMiniPicture = (key: string) => `${SHIP_DIR}/mini/cast-${key}.webp`;

/**
 * a person's home mini: a resident's own (painted once); a member's own painted mini of their look (the feed's
 * author.mini), else the empty mini of their player ship — the ship the same as their scene in the song player
 */
export function miniLookOf(personId: string, author: (Pick<HomeWork["author"], "ship" | "mini"> & { shipColour?: string | null }) | null | undefined, work?: Pick<HomeWork, "id" | "author"> | null): MiniLook {
  const c = (work ? castOfWork(work as HomeWork)?.cast : undefined) ?? (isCastPerson(personId) ? castByKey(personId.slice(5)) : undefined);
  const key = c?.key ?? (isCastPerson(personId) ? personId.slice(5) : null);
  if (key && CAST_SCENES[key]) {
    const ship = CAST_SCENES[key];
    return { ship, src: castMiniPicture(key), painted: true, colour: SPECIAL_BOATS[key]?.glow ?? shipSceneOf(ship).glow };
  }
  const pick = [author?.ship?.ship, author?.mini?.ship].find((x): x is string => !!x && !!SHIP_SCENES[x]);
  const ship = pick ?? shipOfLook(personId, null, author?.shipColour);
  const url = author?.mini?.ship === ship ? author.mini.url : null;
  return { ship, src: url ?? miniPicture(ship), painted: !!url, colour: shipSceneOf(ship).glow };
}

/**
 * audit M8: a figure far back on a home (small on the screen) loads the lighter copy of a resident's picture (the
 * `-s.webp` made next to it: 256 px riders, 384 px boats); a member's picture (stored elsewhere) stays as it is
 */
export const lightPicture = (src: string, far: boolean | undefined): string =>
  far && /^\/planets\/(mars-rider|mercury-ship\/mini)\/cast-[a-z0-9-]+\.webp$/.test(src) && !src.endsWith('-s.webp') ? src.replace(/\.webp$/, '-s.webp') : src;
