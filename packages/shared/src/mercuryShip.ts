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
 * The Mercury HOME keeps, for now, the ships of before (HOME_SHIPS: the catalog ships on the green with a sail, empty)
 * until the client picks a home pattern (design/cast/ship-home).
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
export interface ShipScene {
  disc: readonly [number, number, number];
  glow: string;
}

/**
 * the kept ship scenes (client 2026-12-05: every good sail-less design that Seedream Flash reliably paints a member
 * into — the character at the booth, the ship and the sky above it unchanged; design/cast/ship-sea, test-*).
 */
export const SHIP_SCENES: Readonly<Record<string, ShipScene>> = {
  '01': { disc: [0.5, 0.19, 0.44], glow: '#f5a746' },
  '02': { disc: [0.5, 0.19, 0.44], glow: '#5cc8ff' },
  '03': { disc: [0.5, 0.19, 0.44], glow: '#5c9dff' },
  '04': { disc: [0.5, 0.19, 0.44], glow: '#ffa04f' },
  '06': { disc: [0.5, 0.19, 0.44], glow: '#f5ad46' },
  '07': { disc: [0.5, 0.19, 0.44], glow: '#ff4fd8' },
  '08': { disc: [0.5, 0.19, 0.44], glow: '#f5c46a' },
  '09': { disc: [0.5, 0.19, 0.44], glow: '#a35cff' },
  '10': { disc: [0.5, 0.19, 0.44], glow: '#ff7fb0' },
  '11': { disc: [0.5, 0.19, 0.44], glow: '#ff9a6a' },
  '12': { disc: [0.5, 0.19, 0.44], glow: '#f5a346' },
  '13': { disc: [0.5, 0.19, 0.44], glow: '#8a6dff' },
  '14': { disc: [0.5, 0.19, 0.44], glow: '#ff9346' },
  '16': { disc: [0.5, 0.19, 0.44], glow: '#ff9ad1' },
  '17': { disc: [0.5, 0.19, 0.44], glow: '#a9c8ff' },
  '18': { disc: [0.5, 0.19, 0.44], glow: '#5ff0b0' },
  '19': { disc: [0.5, 0.19, 0.44], glow: '#f5b24f' },
  '20': { disc: [0.5, 0.19, 0.44], glow: '#a8e36b' },
  '21': { disc: [0.5, 0.19, 0.44], glow: '#f5b84f' },
  '22': { disc: [0.5, 0.19, 0.44], glow: '#ff7a3a' },
  '23': { disc: [0.5, 0.19, 0.44], glow: '#f5c16a' },
};
/** the ships a member may sail (every kept scene) */
export const SHIP_CATALOG: readonly string[] = Object.keys(SHIP_SCENES);

/**
 * the Mercury HOME's ships for now (the client has not picked the home pattern yet): the catalog ships of before on the
 * green, sail and all, shown empty with the song's jacket on the sail (HOME_SHIP_SAILS) — a member's home ship is one
 * of these, fixed per member and look like their scene.
 */
export const HOME_SHIPS: readonly string[] = ['01', '02', '03', '04', '08', '11', '12', '14', '16', '17', '18', '19', '20', '23'];
export const HOME_SHIP_SAILS: Readonly<Record<string, ShipQuad>> = {
  '01': [[0.3453, 0.2598], [0.6533, 0.3010], [0.6552, 0.5233], [0.3424, 0.5076]],
  '02': [[0.2608, 0.3117], [0.5367, 0.3003], [0.5501, 0.5192], [0.2709, 0.5094]],
  '03': [[0.4148, 0.3935], [0.6504, 0.3872], [0.6509, 0.5764], [0.4015, 0.5680]],
  '04': [[0.3746, 0.1867], [0.6915, 0.1598], [0.6893, 0.4125], [0.3735, 0.4101]],
  '08': [[0.4143, 0.1342], [0.6495, 0.1787], [0.6544, 0.3442], [0.4233, 0.3243]],
  '11': [[0.3811, 0.2922], [0.5994, 0.2880], [0.5973, 0.4603], [0.3831, 0.4449]],
  '12': [[0.3431, 0.2215], [0.5637, 0.2450], [0.6509, 0.4399], [0.3465, 0.4299]],
  '14': [[0.3547, 0.2272], [0.7041, 0.2617], [0.6965, 0.5039], [0.3657, 0.4973]],
  '16': [[0.3574, 0.2725], [0.6476, 0.2862], [0.6434, 0.5081], [0.3594, 0.4830]],
  '17': [[0.3857, 0.2376], [0.5570, 0.2544], [0.6017, 0.4111], [0.3759, 0.3925]],
  '18': [[0.3721, 0.3502], [0.6330, 0.3275], [0.6303, 0.5414], [0.3612, 0.5367]],
  '19': [[0.3265, 0.2206], [0.6011, 0.2327], [0.6034, 0.4301], [0.3309, 0.4339]],
  '20': [[0.4195, 0.2213], [0.5751, 0.2070], [0.5777, 0.3289], [0.4246, 0.3306]],
  '23': [[0.3901, 0.2633], [0.6701, 0.2533], [0.6701, 0.4685], [0.3931, 0.4658]],
};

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
export const shipSceneOf = (ship: string): ShipScene => SHIP_SCENES[ship] ?? { disc: [0.5, 0.19, 0.44], glow: '#ffc878' };
