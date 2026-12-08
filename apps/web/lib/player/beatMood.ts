import type { CypherBeat } from './cypher/modes';
import { AGEAGE_BEATS, BEAT_MOOD, CHILL_BEATS, EMO_BEATS, HIPHOP_BEATS, JUPITER_FLY_BEATS, JUPITER_PARTY_BEATS, RACE_BEATS, RIDE_JUPITER_BEATS, RIDE_MARS_BEATS, RIDE_MERCURY_BEATS, RIDE_NEPTUNE_BEATS, RIDE_PLUTO_BEATS, RIDE_SATURN_BEATS, RIDE_URANUS_BEATS, RIDE_VENUS_BEATS } from './beatPool';

/**
 * Client 2026-12-08 (バティに「アゲて」「チルにして」): the beats by mood. Each placeholder track carries its mood in
 * tracks.json (mk-beat-pool.py → BEAT_MOOD); production beats dropped in later carry theirs the same way.
 *  - `moodPool(pool, mood)`: the show's own beats of that mood, or — when the show has none of it — every beat of that
 *    mood (a chill show asked to 「アゲて」 borrows the bright ones); no mood: the show's own pool as it was.
 *  - `pickBeat(pool, mood, last)`: one of them at random, never the one playing now when there is another.
 */
export type BeatMood = 'up' | 'chill';

export const moodOfBeat = (b: Pick<CypherBeat, 'src'>): BeatMood | null => (b.src ? (BEAT_MOOD[b.src] ?? null) : null);

const ALL: readonly CypherBeat[] = [...AGEAGE_BEATS, ...HIPHOP_BEATS, ...RACE_BEATS, ...JUPITER_FLY_BEATS, ...JUPITER_PARTY_BEATS, ...CHILL_BEATS, ...EMO_BEATS,
  ...RIDE_SATURN_BEATS, ...RIDE_JUPITER_BEATS, ...RIDE_MERCURY_BEATS, ...RIDE_MARS_BEATS, ...RIDE_VENUS_BEATS, ...RIDE_NEPTUNE_BEATS, ...RIDE_PLUTO_BEATS, ...RIDE_URANUS_BEATS];

export function moodPool(pool: readonly CypherBeat[], mood: BeatMood | null): readonly CypherBeat[] {
  if (!mood) return pool;
  const own = pool.filter((b) => moodOfBeat(b) === mood);
  if (own.length) return own;
  const any = ALL.filter((b) => moodOfBeat(b) === mood);
  return any.length ? any : pool;
}

export function pickBeat(pool: readonly CypherBeat[], mood: BeatMood | null, last: string | null = null, rnd: () => number = Math.random): CypherBeat {
  const from = moodPool(pool, mood);
  const choices = from.length > 1 ? from.filter((b) => (b.src ?? '') !== last) : from;
  return choices[Math.min(choices.length - 1, Math.floor(rnd() * choices.length))];
}
