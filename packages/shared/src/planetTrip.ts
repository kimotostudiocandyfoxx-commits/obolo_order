import type { HomePlanet } from './planetHomeConfig';
import type { HomeWork } from './planetHome';

/**
 * 旅 (client 2026-12-13): where members meet works by people they don't follow. Every planet the same: you go forward
 * (into the screen), three of the planet's icons fly in at once — one per lane, each lane with a fixed meaning — and you
 * always take one (the lane you are in when they arrive; centre at the start). Taken, it opens big: 〔あとで見る〕 (the
 * default after a few seconds: kept in Bluena), 〔いらない〕 (hidden for you), 〔今見る〕. After TRIP_KEEP_GOAL kept,
 * 「今日の収穫」. 上空 (search, categories) is separate.
 */
export const TRIP_LANES = ['trend', 'recommended', 'fresh'] as const;
export type TripLane = (typeof TRIP_LANES)[number];

/** lane → screen place (left / centre / right) and its label */
export const TRIP_LANE_PLACE: Record<TripLane, -1 | 0 | 1> = { trend: -1, recommended: 0, fresh: 1 };
export const TRIP_LANE_LABEL: Record<TripLane, string> = { trend: 'いま流行り', recommended: 'あなたにおすすめ', fresh: 'まだ知らない人' };

/** how many each list carries per call; kept items before 「今日の収穫」; picks per chapter (background change) */
export const TRIP_LIST_MAX = 18;
export const TRIP_KEEP_GOAL = 10;
export const TRIP_CHAPTER_PICKS = 5;

export interface PlanetTripView {
  planet: HomePlanet;
  /** under 15 or no birth year: strangers never come — the lists are their dachi's and 推し's works instead */
  young: boolean;
  trend: HomeWork[];
  recommended: HomeWork[];
  fresh: HomeWork[];
}

export type TripTrio = Record<TripLane, HomeWork | null>;

/**
 * the next trio from the three lists: one per lane, never a work twice in the trip (`seen`), and — while possible —
 * never the same maker twice in one trio; an empty lane borrows from the others (fallback order: recommended, trend, fresh)
 */
export function nextTrio(view: Pick<PlanetTripView, TripLane>, seen: ReadonlySet<string>): TripTrio {
  const used = new Set<string>();
  const makers = new Set<string>();
  const take = (list: readonly HomeWork[], strict: boolean): HomeWork | null => {
    for (const w of list) {
      if (seen.has(w.id) || used.has(w.id)) continue;
      if (strict && makers.has(w.author.id)) continue;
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
