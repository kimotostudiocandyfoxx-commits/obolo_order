import type { HomeRel, HomeWork, SongLyricLine } from "@obolo/shared";

/**
 * Client 2026-12-04 (水星): a ship tapped on the home opens a player like a music app's — the jacket square, the title
 * and its maker, the lyrics in time; ⏮ ⏯ ⏭, a swipe left / right for the next / previous song, and the next one plays by
 * itself when a song ends. Closed, the song goes on under a small bar at the bottom of the home. The rules here
 * (mercury.test.ts): the order of the songs and which line of the lyrics is being sung.
 */

/** one song in the queue: the work and who made it */
export interface QueueSong {
  work: HomeWork;
  maker: { id: string; name: string; rel: HomeRel };
}

/** the order the makers' songs come in: 推し, then ダチ, then everyone else (your own last) */
export const REL_ORDER: Record<HomeRel, number> = {
  oshi: 0,
  dachi: 1,
  stranger: 2,
  own: 3,
};

/** a song is something with sound (not a picture) */
const isSong = (w: HomeWork) =>
  !!w.url && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url);

/**
 * the queue from the songs on the home, starting with the one tapped: after it, 推し's songs, ダチ's, then the others
 * (each person's newest first, as the home has them); every song once
 */
export function songQueue(
  people: readonly {
    id: string;
    name: string;
    rel: HomeRel;
    works: readonly HomeWork[];
  }[],
  start: QueueSong,
): QueueSong[] {
  const ranked = people
    .map((p, i) => ({ p, i }))
    .sort((a, b) => REL_ORDER[a.p.rel] - REL_ORDER[b.p.rel] || a.i - b.i)
    .flatMap(({ p }) =>
      p.works
        .filter(isSong)
        .map((work) => ({
          work,
          maker: { id: p.id, name: p.name, rel: p.rel },
        })),
    );
  const seen = new Set<string>([start.work.id]);
  const rest = ranked.filter((s) =>
    seen.has(s.work.id) ? false : (seen.add(s.work.id), true),
  );
  return [start, ...rest];
}

/** how many of the songs just played are kept out of the random pick (no immediate repeats) */
export const RECENT_KEEP = 6;

/**
 * Client 2026-12-05 (production R48): ⏭, a swipe to the next and a song ending pick a RANDOM song from the OTHER people
 * on the Mercury home — never the same maker as the one playing, and none of the songs just played. If nobody else has a
 * song, the same maker's other songs; if there is nothing else at all, null (the song simply plays again).
 * `rand` is Math.random by default (tests pass their own).
 */
export function pickNext(
  pool: readonly QueueSong[],
  current: QueueSong | null | undefined,
  played: readonly QueueSong[],
  rand: () => number = Math.random,
): QueueSong | null {
  const recent = new Set(played.slice(-RECENT_KEEP).map((s) => s.work.id));
  if (current) recent.add(current.work.id);
  const others = (fresh: boolean) =>
    pool.filter((s) => s.maker.id !== current?.maker.id && (!fresh || !recent.has(s.work.id)));
  const same = pool.filter((s) => s.maker.id === current?.maker.id && s.work.id !== current?.work.id);
  const from = [others(true), others(false), same].find((l) => l.length > 0);
  if (!from) return null;
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
}

/** the next song (round again after the last) and the previous one (to the last from the first) */
export const nextIndex = (i: number, n: number) => (n ? (i + 1) % n : 0);
export const prevIndex = (i: number, n: number) => (n ? (i - 1 + n) % n : 0);
/** ⏮ a few seconds into a song starts it again; at its very start it goes back to the song before (as music apps do) */
export const RESTART_AFTER_S = 3;
export const prevGoesBack = (sec: number) => sec < RESTART_AFTER_S;

/** the line being sung at `sec` (-1 before the first) */
export function currentLine(
  lines: readonly SongLyricLine[],
  sec: number,
): number {
  let k = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i].t <= sec) k = i;
  return k;
}

/**
 * the lyric list scrolled so the line being sung sits at `anchor` (0..1 of the area's height): the offset (px) to move the
 * list by, given each line's top and height in it
 */
export function scrollFor(
  tops: readonly number[],
  heights: readonly number[],
  cur: number,
  areaH: number,
  anchor = 0.38,
): number {
  if (!tops.length) return 0;
  const k = Math.max(0, Math.min(tops.length - 1, cur));
  return tops[k] + (heights[k] ?? 0) / 2 - areaH * anchor;
}
