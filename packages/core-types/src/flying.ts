/**
 * The 88-hour life of a posted work (DECISIONS #1, #2). Copied from packages/shared/src/flying.ts (not imported): flying while
 * now < posted_at + 88 h, then the work lives inside its My-○○. No field, no cron, no job.
 */
export const FLY_HOURS = 88;
export const FLY_MS = FLY_HOURS * 3600_000;

type When = string | number | Date;
const ms = (t: When) => (t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Date.parse(t));

/** the moment a work posted at `postedAt` goes back inside its maker's own place */
export const flyUntil = (postedAt: When): Date => new Date(ms(postedAt) + FLY_MS);

/** still out in the planet's shared place: 87:59 -> true, 88:00 -> false */
export function isFlying(postedAt: When | null | undefined, now: When = Date.now()): boolean {
  if (postedAt == null) return false;
  const t = ms(postedAt);
  return Number.isFinite(t) && t > ms(now) - FLY_MS;
}

/** posts made after this moment are still flying (for a `posted_at > since` query) */
export const flyingSince = (now: When = Date.now()): Date => new Date(ms(now) - FLY_MS);
