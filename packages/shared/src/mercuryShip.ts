/**
 * Client 2026-12-05 (水星の船, decided: sail-less, painted with the sea, the jacket as a round record — disc ①): every
 * member sails their own ship in Mercury's song player — ONE picture per look, painted on Seedream 5.0 Flash when the
 * look is confirmed (with the other pictures of the profile look): a kept ship SCENE (a sail-less ship already sitting
 * in the night sea, its DJ booth empty — Seedream Pro paintings, design/cast/ship-sea) with the member drawn in as a
 * chibi DJing at the booth (packages/ai MERCURY_SHIP_PROMPT; the painter keeps the scene's framing). The whole picture
 * is the player's background; the song's jacket floats in the open sky above the ship as a round spinning record with a
 * soft neon glow of the ship's light colour behind it (SHIP_SCENES: where the record goes and its glow), at no cost per
 * song. A figure composited onto a ship looked pasted on (design/cast/ship-userfit); a ship painted alone and set on the
 * sea floated (design/cast/ship-blend) — hence one painted scene.
 *
 * Which ship: chosen at random among all kept ships, whatever planet the member chose on day 2 (client: more variety),
 * fixed per member and look (a stable hash) — it never changes on a reload; a new look may sail another ship.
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
 * light): `disc` = [centre x, centre y, diameter], fractions of the picture's width, height and width. Measured on the
 * empty scene (scripts/planet-home/ship-sea.py: the main hue of the ship's lights, art-directed where the sky's aurora
 * misled it); a member's picture keeps the scene's framing (the painter is told to; the check after painting makes
 * sure the record's sky is still open).
 */
// client 2026-12-05: the record floats just a little above the character (lower than the first shared 0.2), set per
// scene by eye from the cast scenes on each ship (the character's head top − 0.03); on 06, 08, 10, 16 and 20 the empty
// scene has a record painted in the sky, so there the circle is placed (and a little bigger) to cover it
export interface ShipScene {
  disc: readonly [number, number, number];
  glow: string;
}

/**
 * the kept ship scenes (client 2026-12-05: every good sail-less design that Seedream Flash reliably paints a member
 * into — the character at the booth, the ship and the sky above it unchanged; design/cast/ship-sea, test-*).
 */
export const SHIP_SCENES: Readonly<Record<string, ShipScene>> = {
  '01': { disc: [0.5, 0.3, 0.38], glow: '#f5a746' },
  '02': { disc: [0.5, 0.28, 0.38], glow: '#5cc8ff' },
  '03': { disc: [0.5, 0.32, 0.38], glow: '#5c9dff' },
  '04': { disc: [0.5, 0.25, 0.38], glow: '#ffa04f' },
  '06': { disc: [0.5, 0.29, 0.4], glow: '#f5ad46' },
  '07': { disc: [0.5, 0.24, 0.38], glow: '#ff4fd8' },
  '08': { disc: [0.5, 0.29, 0.42], glow: '#f5c46a' },
  '09': { disc: [0.5, 0.38, 0.38], glow: '#a35cff' },
  '10': { disc: [0.49, 0.285, 0.44], glow: '#ff7fb0' },
  '11': { disc: [0.5, 0.33, 0.38], glow: '#ff9a6a' },
  '12': { disc: [0.5, 0.33, 0.38], glow: '#f5a346' },
  '13': { disc: [0.5, 0.25, 0.38], glow: '#8a6dff' },
  '14': { disc: [0.5, 0.25, 0.38], glow: '#ff9346' },
  '16': { disc: [0.55, 0.275, 0.46], glow: '#ff9ad1' },
  '17': { disc: [0.5, 0.36, 0.38], glow: '#a9c8ff' },
  '18': { disc: [0.5, 0.38, 0.38], glow: '#5ff0b0' },
  '19': { disc: [0.5, 0.28, 0.38], glow: '#f5b24f' },
  '20': { disc: [0.51, 0.28, 0.48], glow: '#a8e36b' },
  '21': { disc: [0.5, 0.28, 0.38], glow: '#f5b84f' },
  '22': { disc: [0.5, 0.31, 0.38], glow: '#ff7a3a' },
  '23': { disc: [0.5, 0.34, 0.38], glow: '#f5c16a' },
};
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
  /** paintings spent */
  tries?: number;
  /** every try failed a check: the empty scene is shown */
  failed?: boolean;
}

/** a number from a string, the same every time */
export const stableHash = (s: string): number => [...s].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0, 7);

/** the ship of a member's look (random among the kept ships, fixed per member and look) */
export function shipOfLook(userId: string, look: string | null | undefined, catalog: readonly string[] = SHIP_CATALOG): string {
  return catalog[stableHash(`${userId}|${look ?? ''}`) % catalog.length];
}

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
  const same = r && r.of === look ? r : null;
  return !same?.url && !same?.failed && (same?.tries ?? 0) < MERCURY_SHIP_TRIES;
}

/** what the app draws for a person's ship: the scene, and their painted picture when there is one for the look */
export interface MercuryShipView {
  ship: string;
  url: string | null;
}

/** the view of a member's ship for the look they wear now (a record of a ship no longer kept counts as none) */
export function mercuryShipViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined): MercuryShipView {
  const r = mercuryShipRecordOf(json);
  if (r && look && r.of === look && SHIP_SCENES[r.ship]) return { ship: r.ship, url: r.url ?? null };
  return { ship: shipOfLook(userId, look), url: null };
}

/** the record and glow of a scene (a default for an unknown one) */
export const shipSceneOf = (ship: string): ShipScene => SHIP_SCENES[ship] ?? { disc: [0.5, 0.2, 0.4], glow: '#ffc878' };

/**
 * Client 2026-12-05 (水星のホーム, decided): the HOME's boats are cute deformed minis of the member's player ship (its 1–2
 * signature motifs, colours and lights kept, chunky like a premium toy) with the member's chibi big and cute at the DJ
 * booth — the boat only a little bigger than the chibi. One empty mini per kept player ship (Seedream Flash, made once:
 * design/cast/miniboat boat-*), and per member ONE picture per look: FLUX.2 klein repaints the mini of their player ship
 * with their chibi DJing at its booth (references: that mini, their chibi), on a plain light-grey background, cut out
 * by the background-removal model and checked (no leftover background box, a character at the booth on the boat) — one
 * repaint, then the empty mini. Residents, KIMORIN⭐︎ and MIKIE⭐︎ have theirs painted once on Flash (cast-*).
 */
export const MERCURY_MINI_MODEL = 'runware:400@4';
/** painted square, stored smaller with its alpha (webp) */
export const MERCURY_MINI_SIZE: readonly [number, number] = [1024, 1024];
export const MERCURY_MINI_STORED: readonly [number, number] = [512, 512];
export const MERCURY_MINI_TRIES = 2;
export const MERCURY_MINI_KEY = 'look.mini';

export interface MercuryMiniRecord {
  /** the look (avatar URL) it was painted for */
  of: string;
  /** the player ship whose mini it is */
  ship: string;
  /** the painted mini with them on it (cut out, alpha); missing until painted, or when every try failed */
  url?: string;
  tries?: number;
  failed?: boolean;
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
  const same = r && r.of === look ? r : null;
  return !same?.url && !same?.failed && (same?.tries ?? 0) < MERCURY_MINI_TRIES;
}

/** the view of a member's home mini for the look they wear now: its player ship, and their painted mini when there is one */
export function mercuryMiniViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined): MercuryShipView {
  const ship = mercuryShipViewOf(userId, look, json).ship;
  const r = mercuryMiniRecordOf(json);
  return { ship, url: r && look && r.of === look && r.ship === ship ? (r.url ?? null) : null };
}
