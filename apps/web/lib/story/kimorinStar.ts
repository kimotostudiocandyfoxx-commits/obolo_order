import { JOURNEY_DONE } from '@obolo/shared';

/**
 * KIMORIN's name (script M-R351, client 2026-11-29): 「KIMORIN」 until day 6, when MIKIE⭐︎DRILL gives him his star on the
 * Moon (D07-S001: 〔テロップ：KIMORINが、KIMORIN⭐︎になった〕) — 「KIMORIN⭐︎」 from that caption on: the story's name
 * plates, the dachi thread, the homes' name tags. The caption's 'set' step saves the flag (as d6.kimorin_star with the
 * day's answers); a day after day 6 has it by its number (accounts that went past day 6 before the flag existed too).
 */
export const KIMORIN_STAR_FLAG = 'kimorin_star';
/** the day of the caption */
export const KIMORIN_STAR_DAY = 6;
export const KIMORIN_PLAIN = 'KIMORIN';
export const KIMORIN_STARRED = 'KIMORIN⭐︎';

export const kimorinName = (star: boolean): string => (star ? KIMORIN_STARRED : KIMORIN_PLAIN);

/**
 * M-R471 (story 2026-12-10): KIMORIN keeps his plain name for the whole first trip — the day-6 caption and the automatic
 * star after day 6 are gone. The star comes once the first trip is over (journey done, or the member became Obolo Order).
 * `story` (the day-6 flag of before) no longer counts; the parameter stays for callers.
 */
export function kimorinStarOf(day: number, _story?: Record<string, string> | null, ordered = false): boolean {
  return ordered || day >= JOURNEY_DONE;
}

/** the same for the signed-in member (GET /me) */
export function kimorinStarOfMe(me: { journeyDay: number; story?: Record<string, string> | null; orderedAt?: string | Date | null } | null | undefined): boolean {
  return !!me && kimorinStarOf(me.journeyDay, me.story, !!me.orderedAt);
}
