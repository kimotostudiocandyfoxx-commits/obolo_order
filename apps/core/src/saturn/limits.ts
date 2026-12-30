import { CoreError } from '../errors';

/**
 * A tiny in-memory sliding-window limiter (per process; a deployed core with several instances multiplies the allowance, which is fine for a courtesy cap).
 * `clock` is injected so tests move time. Nothing is stored about WHAT was asked, only when.
 */
export function makeLimiter(clock: () => Date) {
  const hits = new Map<string, number[]>();
  return {
    /** counts one request of `who` under `bucket`; throws RATE_LIMITED (429) when more than `max` fell in the last minute */
    hit(who: string, bucket: string, max: number): void {
      const now = clock().getTime();
      const key = `${bucket}:${who}`;
      const list = (hits.get(key) ?? []).filter((t) => t > now - 60_000);
      if (list.length >= max) {
        hits.set(key, list);
        throw new CoreError('RATE_LIMITED', 'Too many requests: slow down a little');
      }
      list.push(now);
      hits.set(key, list);
      if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => t > now - 60_000)) hits.delete(k);
    },
  };
}
export const EXPLORE_FEED_PER_MINUTE = 60;
export const EXPLORE_COURSES_PER_MINUTE = 12;
/** the course list is cached per viewer for this long (a stale value only changes the colour of a course) */
export const EXPLORE_COURSES_CACHE_MS = 300_000;
