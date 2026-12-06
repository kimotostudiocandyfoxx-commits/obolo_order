/**
 * Client 2026-12-05 (水星の船, decided: sail-less, painted with the sea, the jacket as a round record — disc ①): every
 * member sails their own ship in Mercury's song player — ONE picture per look, painted on Seedream 5.0 Flash when the
 * look is confirmed (with the other pictures of the profile look): a kept ship SCENE (a sail-less ship already sitting
 * in the night sea, its DJ booth empty — since 2026-12-06 GPT-Image-2.5 Sunburst paintings, design/cast/merc-gpt, each
 * design in all ten member colours) with the member drawn in as a
 * chibi DJing at the booth (packages/ai MERCURY_SHIP_PROMPT; the painter keeps the scene's framing). The whole picture
 * is the player's background; the song's jacket floats in the open sky above the ship as a round spinning record with a
 * soft neon glow of the ship's light colour behind it (SHIP_SCENES: where the record goes and its glow), at no cost per
 * song. A figure composited onto a ship looked pasted on (design/cast/ship-userfit); a ship painted alone and set on the
 * sea floated (design/cast/ship-blend) — hence one painted scene.
 *
 * Which ship (client 2026-12-06): the member's day-2 colour and a design at random among the kept ones, whatever planet
 * the member chose on day 2, fixed per member and look (a stable hash) — it never changes on a reload; a new look may
 * sail another design. A record of a ship no longer kept (the Seedream ships of before) counts as none.
 * Until a member's picture is painted (members of before, or every try failed) the app shows the assigned scene with
 * nobody aboard — never a figure pasted on it, never another person.
 *
 * The Mercury HOME shows each person's mini (a cute deformed version of their player ship with them DJing: below).
 */

/** the painter (~$0.0193 ≈ ¥2.9 a picture at the default rates) */
export const MERCURY_SHIP_MODEL = 'bytedance:seedream@5.0-flash';
/** painted at this size (9:16, the scenes' frame) and stored at MERCURY_SHIP_STORED */
export const MERCURY_SHIP_SIZE: readonly [number, number] = [1152, 2048];
export const MERCURY_SHIP_STORED: readonly [number, number] = [720, 1280];
/** paintings of one look's ship in all (the first and one retry when a check fails); then the empty scene */
export const MERCURY_SHIP_TRIES = 2;
/** where it is kept: users.onboarding_json under this key, a JSON MercuryShipRecord */
export const MERCURY_SHIP_KEY = 'look.ship';

/** a point on a picture, as fractions of its width / height */
export type ShipPt = readonly [number, number];
/** four corners on a picture: top-left, top-right, bottom-right, bottom-left */
export type ShipQuad = readonly [ShipPt, ShipPt, ShipPt, ShipPt];

/**
 * where the round record floats on a scene (the open sky above the ship) and the colour of its glow (the ship's own
 * light): `disc` = [centre x, centre y, diameter], fractions of the picture's width, height and width. Measured per
 * design on the empty scenes (every colour of a design keeps its composition); a member's picture keeps the scene's
 * framing (the painter is told to; the check after painting makes sure the record's sky is still open).
 */
export interface ShipScene {
  disc: readonly [number, number, number];
  glow: string;
}

/**
 * Client 2026-12-06 (redesign, GPT-Image-2.5 Sunburst: design/cast/merc-gpt, scripts/planet-home/merc-gpt-queue.py):
 * every ship design is painted in all ten member colours (GACHA_PALETTE — the day-2 favourite colour
 * `d2.f_d03_colour`), its lights, glow and trims in that colour. A ship id is `<design>-<colour>` (e.g. `g03-sky`).
 * The kept designs (every one Seedream Flash reliably paints a member into: design/cast/merc-gpt test-*) and where the
 * record floats on each (measured on the empty scenes, just above the DJ booth).
 */
// client 2026-12-06 (the record covered a DJ's face — the dragon longship): the record's lower edge 0.04 above the
// highest head top (ears, hats and the dragon prow counted) over the Flash checks (design/cast/merc-gpt test-NN-fox /
// -rabbit) AND every cast scene of the design; its top kept below the header (>= 0.08), the record a little smaller
// where the sky is short (g04, g08, g10)
export const SHIP_DESIGNS: Readonly<Record<string, readonly [number, number, number]>> = {
  // 01 lantern junk with a pagoda cabin
  g01: [0.5, 0.273, 0.38],
  // 02 ice-crystal ship
  g02: [0.5, 0.213, 0.38],
  // 03 star-chart clipper
  g03: [0.5, 0.263, 0.38],
  // 04 a great whale with a deck on its back
  g04: [0.5, 0.166, 0.3],
  // 05 white marble palace barge
  g05: [0.5, 0.273, 0.38],
  // 06 shrine boat with a torii and cherry trees
  g06: [0.5, 0.243, 0.38],
  // 07 arabian-nights dhow
  g07: [0.5, 0.228, 0.38],
  // 08 dragon-prow longship
  g08: [0.5, 0.176, 0.3],
  // 09 party yacht with a disco ball
  g09: [0.5, 0.218, 0.38],
  // 10 baroque crescent-moon gondola barge
  g10: [0.5, 0.187, 0.33],
  // 11 gothic ship with rose windows
  g11: [0.5, 0.228, 0.38],
  // 12 a ship under a glowing jellyfish dome
  g12: [0.5, 0.238, 0.38],
};
/** the member colours a ship is painted in (GACHA_PALETTE ids) and the record's glow on it */
export const SHIP_COLOURS: Readonly<Record<string, string>> = {
  red: '#e03a45',
  orange: '#f28a2e',
  yellow: '#f2c94c',
  green: '#3fa65b',
  sky: '#6cc6ee',
  blue: '#2f5bd3',
  purple: '#9b72f0',
  pink: '#f28db8',
  white: '#f5f2ea',
  // a black ship's lights are silver
  black: '#c8d0e0',
};
const COLOUR_IDS = Object.keys(SHIP_COLOURS);
export const shipId = (design: string, colour: string): string => `${design}-${colour}`;
/** the design and colour of a kept ship id (null for any other) */
export function shipParts(ship: string): { design: string; colour: string } | null {
  const m = /^(g\d\d)-([a-z]+)$/.exec(ship);
  return m && SHIP_DESIGNS[m[1]] && SHIP_COLOURS[m[2]] ? { design: m[1], colour: m[2] } : null;
}

/** every kept ship scene: each design in each colour */
export const SHIP_SCENES: Readonly<Record<string, ShipScene>> = Object.fromEntries(
  Object.entries(SHIP_DESIGNS).flatMap(([d, disc]) => COLOUR_IDS.map((c) => [shipId(d, c), { disc, glow: SHIP_COLOURS[c] }] as const)),
);
/** the ships a member may sail (every kept scene) */
export const SHIP_CATALOG: readonly string[] = Object.keys(SHIP_SCENES);

export interface MercuryShipRecord {
  /** the look (avatar URL) it was painted for */
  of: string;
  /** the ship scene it was painted on */
  ship: string;
  /** the painted scene (9:16); missing until painted, or when every try failed */
  url?: string;
  /** where the record floats on it and its glow (copied from the scene when painted) */
  disc?: readonly [number, number, number];
  glow?: string;
  /**
   * the top of their head on the painted scene (a fraction of its height, measured against the empty scene when painted:
   * shipHeadOf) — the record is kept above it (discAboveHead); missing on a scene painted before it was measured
   */
  head?: number;
  /** paintings spent */
  tries?: number;
  /** every try failed a check: the empty scene is shown */
  failed?: boolean;
}

/** a number from a string, the same every time */
export const stableHash = (s: string): number => [...s].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0, 7);

/** where the day-2 favourite colour is kept (recordColour.ts DAY2_COLOUR_KEY) */
const COLOUR_KEY = 'd2.f_d03_colour';

/**
 * the ship of a member's look (client 2026-12-06): in their colour (the day-2 favourite; none or おまかせ → one picked
 * by a stable hash of their id), the design at random among the kept ones — fixed per member and look
 */
export function shipOfLook(userId: string, look: string | null | undefined, colour?: string | null): string {
  const designs = Object.keys(SHIP_DESIGNS);
  const c = colour && SHIP_COLOURS[colour] ? colour : COLOUR_IDS[(stableHash(`colour|${userId}`) >>> 5) % COLOUR_IDS.length];
  return shipId(designs[stableHash(`${userId}|${look ?? ''}`) % designs.length], c);
}

/** the member's colour as kept in their story answers (null when none) */
export const shipColourOf = (json: Record<string, unknown> | null | undefined): string | null => {
  const c = json?.[COLOUR_KEY];
  return typeof c === 'string' && SHIP_COLOURS[c] ? c : null;
};

/** the record kept in onboarding_json (null when none or unreadable) */
export function mercuryShipRecordOf(json: Record<string, unknown> | null | undefined): MercuryShipRecord | null {
  const raw = json?.[MERCURY_SHIP_KEY];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const r = JSON.parse(raw) as MercuryShipRecord;
    return r && typeof r.of === 'string' && typeof r.ship === 'string' ? r : null;
  } catch {
    return null;
  }
}

/** whether a look's ship is still to paint (none for this look, or painted for another, tries left, not given up) */
export function mercuryShipToMake(r: MercuryShipRecord | null, look: string): boolean {
  const same = r && r.of === look && SHIP_SCENES[r.ship] ? r : null;
  return !same?.url && !same?.failed && (same?.tries ?? 0) < MERCURY_SHIP_TRIES;
}

/** what the app draws for a person's ship: the scene, and their painted picture when there is one for the look */
export interface MercuryShipView {
  ship: string;
  url: string | null;
  /** the top of their head on the painted picture (MercuryShipRecord.head; only with `url`) */
  head?: number | null;
}

/** the view of a member's ship for the look they wear now (a record of a ship no longer kept counts as none) */
export function mercuryShipViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined): MercuryShipView {
  const r = mercuryShipRecordOf(json);
  if (r && look && r.of === look && SHIP_SCENES[r.ship]) return { ship: r.ship, url: r.url ?? null, ...(r.url && typeof r.head === 'number' ? { head: r.head } : {}) };
  return { ship: shipOfLook(userId, look, shipColourOf(json)), url: null };
}

/** the record's lower edge at least this far above the head top (fraction of the picture's height) */
export const DISC_HEAD_GAP = 0.03;
/** the record's top never above this (the player's header) */
export const DISC_TOP_MIN = 0.08;
/** the record never smaller than this (fraction of the picture's width) */
export const DISC_MIN_D = 0.22;
/** a disc's diameter as a fraction of the picture's HEIGHT (the scenes are 9:16) */
const DISC_H = 9 / 16;

/**
 * client 2026-12-06 (the record covered a DJ's face): the record on a member's own painted scene — the design's place,
 * lifted so its lower edge stays DISC_HEAD_GAP above their measured head top, and made smaller (never below DISC_MIN_D)
 * when lifting would push it into the header. No head measured (a scene of before, the cast's): the design's place.
 */
export function discAboveHead(disc: readonly [number, number, number], head?: number | null): readonly [number, number, number] {
  const [cx, cy, d] = disc;
  if (typeof head !== 'number' || !(head > 0 && head < 1)) return disc;
  const limit = head - DISC_HEAD_GAP;
  if (cy + (d / 2) * DISC_H <= limit) return disc;
  // lifted: its lower edge on the limit
  const lifted = limit - (d / 2) * DISC_H;
  if (lifted - (d / 2) * DISC_H >= DISC_TOP_MIN) return [cx, round3(lifted), d];
  // no room: smaller, between the header and the limit
  const d2 = Math.max(DISC_MIN_D, Math.floor(Math.min(d, (limit - DISC_TOP_MIN) / DISC_H) * 1000) / 1000);
  return [cx, round3(DISC_TOP_MIN + (d2 / 2) * DISC_H), d2];
}

/** whether the record (placed by discAboveHead) clears a head top: the painting check after a member's scene */
export function discClearsHead(disc: readonly [number, number, number], head: number | null | undefined): boolean {
  const [, cy, d] = discAboveHead(disc, head);
  return typeof head !== 'number' || cy + (d / 2) * DISC_H <= head - DISC_HEAD_GAP + 1e-3;
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** the record and glow of a scene (a default for an unknown one) */
export const shipSceneOf = (ship: string): ShipScene => SHIP_SCENES[ship] ?? { disc: [0.5, 0.2, 0.4], glow: '#ffc878' };

/**
 * Client 2026-12-05 (水星のホーム, decided) → 2026-12-06 (the layered minis): the HOME's boats are the angled mini of the
 * member's player ship (empty booth; mercuryLayer LAYER_RIGS) with their existing Saturn chibi standing big behind the
 * booth and the boat's in-front parts over its lower body — baked once per look by mercuryLayerCompose (no model, no
 * cost). Residents' minis are baked the same way (scripts/planet-home/merc-layer/bake.ts). A record of the painted minis
 * before this (no `v`) no longer counts: the app shows the empty angled boat until the layered one is baked.
 * MERCURY_MINI_MODEL is kept only for the old painted minis' history.
 */
export const MERCURY_MINI_MODEL = 'runware:400@4';
/** painted square, stored smaller with its alpha (webp) */
export const MERCURY_MINI_SIZE: readonly [number, number] = [1024, 1024];
/** stored square with its alpha (webp); 768 since the layered minis (the home's front boats are big: sharp on a phone) */
export const MERCURY_MINI_STORED: readonly [number, number] = [768, 768];
export const MERCURY_MINI_TRIES = 2;
export const MERCURY_MINI_KEY = 'look.mini';
/** the layered minis (2026-12-06); records without it were painted on klein and are made again */
export const MERCURY_MINI_VERSION = 2;

export interface MercuryMiniRecord {
  /** the look (avatar URL) it was painted for */
  of: string;
  /** the player ship whose mini it is */
  ship: string;
  /** the painted mini with them on it (cut out, alpha); missing until painted, or when every try failed */
  url?: string;
  tries?: number;
  failed?: boolean;
  /** MERCURY_MINI_VERSION of the way it was made */
  v?: number;
}

/** the mini record kept in onboarding_json (null when none or unreadable) */
export function mercuryMiniRecordOf(json: Record<string, unknown> | null | undefined): MercuryMiniRecord | null {
  const raw = json?.[MERCURY_MINI_KEY];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const r = JSON.parse(raw) as MercuryMiniRecord;
    return r && typeof r.of === 'string' && typeof r.ship === 'string' ? r : null;
  } catch {
    return null;
  }
}

/** whether a look's mini is still to paint */
export function mercuryMiniToMake(r: MercuryMiniRecord | null, look: string): boolean {
  const same = r && r.of === look && SHIP_SCENES[r.ship] && r.v === MERCURY_MINI_VERSION ? r : null;
  return !same?.url && !same?.failed && (same?.tries ?? 0) < MERCURY_MINI_TRIES;
}

/** the view of a member's home mini for the look they wear now: its player ship, and their painted mini when there is one */
export function mercuryMiniViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined): MercuryShipView {
  const ship = mercuryShipViewOf(userId, look, json).ship;
  const r = mercuryMiniRecordOf(json);
  return { ship, url: r && look && r.of === look && r.ship === ship && r.v === MERCURY_MINI_VERSION ? (r.url ?? null) : null };
}
