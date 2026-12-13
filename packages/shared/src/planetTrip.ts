import type { HomePlanet } from './planetHomeConfig';
import type { HomeWork } from './planetHome';

/**
 * 旅 (client 2026-12-13): where members meet works by people they don't follow. Every planet the same: you go forward
 * (into the screen), three of the planet's icons fly in at once — one per lane, each lane with a fixed meaning — and you
 * always take one (the lane you are in when they arrive; centre at the start). Taken, it opens as a hologram at the top:
 * 〔あとで見る〕 (kept in Bluena) or 〔今すぐ見る〕. Polish round 2 (client 2026-12-13): nothing chosen = it is NOT kept —
 * the card dissolves over a few seconds and the work is passed (a mild no: not offered on your trips for TRIP_PASS_DAYS).
 * Kept ones fill the planet's TRIP_SLOTS slots; all full, 「今日の収穫」. 上空 (search, categories) is separate.
 */
export const TRIP_LANES = ['trend', 'recommended', 'fresh'] as const;
export type TripLane = (typeof TRIP_LANES)[number];

/** lane → screen place (left / centre / right) and its label */
export const TRIP_LANE_PLACE: Record<TripLane, -1 | 0 | 1> = { trend: -1, recommended: 0, fresh: 1 };
export const TRIP_LANE_LABEL: Record<TripLane, string> = { trend: 'いま流行り', recommended: 'あなたにおすすめ', fresh: 'まだ知らない人' };

/** how many each list carries per call; picks per chapter (background change) */
export const TRIP_LIST_MAX = 18;
export const TRIP_CHAPTER_PICKS = 5;

export interface PlanetTripView {
  planet: HomePlanet;
  /** under 15 or no birth year: strangers never come — the lists are their dachi's and 推し's works instead */
  young: boolean;
  trend: HomeWork[];
  recommended: HomeWork[];
  fresh: HomeWork[];
  /**
   * client 2026-12-13: the lane you keep from most (from your past picks, every planet) — the trip starts you there;
   * null until there are TRIP_LEAN_MIN picks or no lane stands out
   */
  lean?: TripLane | null;
  /**
   * client 2026-12-13: the trip's TRIP_SLOTS slots (Mars: a hangar of 8 ムーフォー) — what you kept on a trip here and have
   * not watched or let go yet, oldest first. All full: the trip does not start; 「格納庫がいっぱい」 and the harvest instead
   */
  slots?: HomeWork[];
}

/**
 * client 2026-12-13: each planet's trip holds TRIP_SLOTS kept works. One kept takes a slot; watched (played to
 * TRIP_WATCHED_SHARE of its length, or to its end) or let go frees it. All full: the trip ends. No daily cap.
 */
export const TRIP_SLOTS = 8;
/** a passed work (taken, nothing chosen) is not offered again on that viewer's trips for this many days */
export const TRIP_PASS_DAYS = 14;
export const TRIP_WATCHED_SHARE = 0.8;

/** picks needed before a lane can lead; the share of kept picks it needs */
export const TRIP_LEAN_MIN = 6;
export const TRIP_LEAN_SHARE = 0.45;

/**
 * the lane a member keeps from most (only kept picks count; a let-go one says the work, not the lane, was wrong):
 * at least TRIP_LEAN_MIN kept picks and a share of at least TRIP_LEAN_SHARE, else null. Ties: the order of TRIP_LANES.
 */
export function tripLean(kept: Partial<Record<TripLane, number>>): TripLane | null {
  const total = TRIP_LANES.reduce((n, l) => n + (kept[l] ?? 0), 0);
  if (total < TRIP_LEAN_MIN) return null;
  let best: TripLane | null = null;
  for (const l of TRIP_LANES) if ((kept[l] ?? 0) > (best ? (kept[best] ?? 0) : 0)) best = l;
  return best && (kept[best] ?? 0) / total >= TRIP_LEAN_SHARE ? best : null;
}

/** a member who keeps from まだ知らない人 most: one work per maker there (more people, not more of one) */
export function onePerMaker(list: readonly HomeWork[], max: number): HomeWork[] {
  const seen = new Set<string>();
  const out: HomeWork[] = [];
  for (const w of list) {
    if (seen.has(w.author.id)) continue;
    seen.add(w.author.id);
    out.push(w);
    if (out.length >= max) break;
  }
  return out;
}

export type TripTrio = Record<TripLane, HomeWork | null>;

/**
 * the next trio from the three lists: one per lane, never a work twice in the trip (`seen`), and — while possible —
 * never the same maker twice in one trio; an empty lane borrows from the others (fallback order: recommended, trend, fresh)
 */
export function nextTrio(view: Pick<PlanetTripView, TripLane>, seen: ReadonlySet<string>): TripTrio {
  const used = new Set<string>();
  const makers = new Set<string>();
  // client 2026-12-13 (ポーチ): at most one work for sale in a trio — the trip is not a shop
  let paid = false;
  const take = (list: readonly HomeWork[], strict: boolean): HomeWork | null => {
    for (const w of list) {
      if (seen.has(w.id) || used.has(w.id)) continue;
      if (strict && makers.has(w.author.id)) continue;
      const forSale = (w.price ?? 0) > 0 && !w.owned;
      if (forSale && paid) continue;
      if (forSale) paid = true;
      used.add(w.id);
      makers.add(w.author.id);
      return w;
    }
    return null;
  };
  const out = {} as TripTrio;
  for (const lane of TRIP_LANES) out[lane] = take(view[lane], true) ?? take(view[lane], false);
  const order: TripLane[] = ['recommended', 'trend', 'fresh'];
  for (const lane of TRIP_LANES) {
    if (out[lane]) continue;
    for (const from of order) {
      const w = take(view[from], true) ?? take(view[from], false);
      if (w) {
        out[lane] = w;
        break;
      }
    }
  }
  return out;
}

/** the lane you are in → the lane next to it (−1 left, +1 right), clamped */
export function laneStep(lane: TripLane, d: -1 | 1): TripLane {
  const i = TRIP_LANES.indexOf(lane);
  return TRIP_LANES[Math.max(0, Math.min(TRIP_LANES.length - 1, i + d))];
}
