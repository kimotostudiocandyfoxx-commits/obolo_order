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

/** has {neo} seen the caption: the flag saved, or a journey day after day 6 */
export function kimorinStarOf(day: number, story?: Record<string, string> | null): boolean {
  if (day > KIMORIN_STAR_DAY) return true;
  return Object.keys(story ?? {}).some((k) => k === KIMORIN_STAR_FLAG || k.endsWith(`.${KIMORIN_STAR_FLAG}`));
}

/** the same for the signed-in member (GET /me) */
export function kimorinStarOfMe(me: { journeyDay: number; story?: Record<string, string> | null } | null | undefined): boolean {
  return !!me && kimorinStarOf(me.journeyDay, me.story);
}
