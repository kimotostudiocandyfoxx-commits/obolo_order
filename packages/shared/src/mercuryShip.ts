/**
 * Client 2026-12-04 (水星の船): every member sails their own ship in Mercury's song player and on the Mercury home — ONE
 * picture per look, painted on Seedream 5.0 Flash when the look is confirmed (with the other pictures of the profile
 * look): a ship of the catalog (Seedream Pro paintings, design/cast/ship-catalog; the ones kept after the selection
 * below) with the member drawn into it as a chibi DJing at its booth (packages/ai MERCURY_SHIP_PROMPT). A figure
 * composited onto the ship looked pasted on (design/cast/ship-userfit), so the member is painted in. The sail stays
 * blank: each song's jacket is laid on it in the app (warped onto SHIP_SAILS), at no cost per song.
 *
 * Which ship: chosen at random among all kept ships, whatever planet the member chose on day 2 (client: more variety),
 * fixed per member and look (a stable hash) — it never changes on a reload; a new look may sail another ship.
 * Until a member's picture is painted (members of before, or every try failed) the app shows the assigned catalog ship
 * empty — never a figure pasted on it, never another person.
 */

/** the painter (~$0.0193 ≈ ¥2.9 a picture at the default rates) */
export const MERCURY_SHIP_MODEL = 'bytedance:seedream@5.0-flash';
/** painted at this size (3:4, the catalog ships' frame) and stored at MERCURY_SHIP_STORED */
export const MERCURY_SHIP_SIZE: readonly [number, number] = [1536, 2048];
export const MERCURY_SHIP_STORED: readonly [number, number] = [768, 1024];
/** paintings of one look's ship in all (the first and one retry when a check fails); then the empty catalog ship */
export const MERCURY_SHIP_TRIES = 2;
/** where it is kept: users.onboarding_json under this key, a JSON MercuryShipRecord */
export const MERCURY_SHIP_KEY = 'look.ship';

/**
 * the catalog ships kept after the selection (client 2026-12-04: every good ship that Seedream Flash reliably paints a
 * member into — the character at the booth, the sail left clear, the ship unchanged; design/cast/ship-select). Dropped:
 * 05 06 07 09 10 13 15 21 22 24 — a square sail or panel right behind the booth, where a member's ears or hood (a rabbit's
 * long ears) run into it.
 */
export const SHIP_CATALOG: readonly string[] = ['01', '02', '03', '04', '08', '11', '12', '14', '16', '17', '18', '19', '20', '23'];

/** a point on a ship picture, as fractions of its width / height */
export type ShipPt = readonly [number, number];
/** four corners on a ship picture: top-left, top-right, bottom-right, bottom-left */
export type ShipQuad = readonly [ShipPt, ShipPt, ShipPt, ShipPt];

/**
 * the patch of each catalog ship's sail (or panel) the square jacket is laid on, in the sail's plane — measured on the
 * painting (scripts/planet-home/ship-catalog.py: the blank cream sail, narrowed to a square at its top and pulled in
 * from its edges). A member's picture keeps the ship's framing (the painter is told to), so the same patch serves it;
 * the check after painting makes sure the patch is still blank there.
 */
export const SHIP_SAILS: Readonly<Record<string, ShipQuad>> = {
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
  /** the catalog ship it was painted on */
  ship: string;
  /** the painted picture (cut out on the green, 3:4); missing until painted, or when every try failed */
  url?: string;
  /** paintings spent */
  tries?: number;
  /** every try failed a check: the empty catalog ship is shown */
  failed?: boolean;
}

/** a number from a string, the same every time */
export const stableHash = (s: string): number => [...s].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0, 7);

/** the catalog ship of a member's look (random among the kept ships, fixed per member and look) */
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

/** what the app draws for a person's ship: the catalog ship, and their painted picture when there is one for the look */
export interface MercuryShipView {
  ship: string;
  url: string | null;
}

/** the view of a member's ship for the look they wear now */
export function mercuryShipViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined): MercuryShipView {
  const r = mercuryShipRecordOf(json);
  if (r && look && r.of === look && SHIP_CATALOG.includes(r.ship)) return { ship: r.ship, url: r.url ?? null };
  return { ship: shipOfLook(userId, look), url: null };
}
