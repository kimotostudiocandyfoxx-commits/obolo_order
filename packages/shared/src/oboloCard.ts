import type { DachiView } from './schemas';

/**
 * オボロカード (client decisions 2026-11-29) — a name card with a round code, in place of the one-time 〔ダチの招待状〕
 * (M-R175). Each member has ONE card token: /dachi/<token> keeps working until 〔カードを作り直す〕, which closes the old
 * one at once and gives a new one. Whoever opens it (read with the in-app 〔スキャン〕 or a phone's own camera) can press
 * 〔ダチになる〕 — that is only a request: nothing happens until the card's owner presses 〔ダチになる〕 too (or
 * 〔ことわる〕, or blocks them). No mana either way; the same two-press flow for every age (M-R150 / M-R175: under 15
 * meet only their dachi, and a dachi is made only by both pressing — there is no search and no other way in).
 */

/** after 〔ことわる〕 the same person can not ask the same card's owner again for this long */
export const DACHI_CARD_REFUSE_DAYS = 30;
/** at most this many requests wait for one owner at a time (the oldest are not dropped: new ones are refused) */
export const DACHI_CARD_PENDING_MAX = 30;
/** a person can send at most this many requests a day (any cards) */
export const DACHI_CARD_REQUESTS_PER_DAY = 20;

/** the token in the card's URL (base64url, 24 characters from 18 random bytes) */
export const DACHI_CARD_TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
/** the card's URL — the same page a phone's own camera opens */
export const oboloCardPath = (token: string) => `/dachi/${token}`;
/** the token back from something read by the camera (the full URL, a path, or the bare token); null = not a card */
export function oboloCardTokenOf(text: string | null | undefined): string | null {
  const t = (text ?? '').trim();
  const m = /\/dachi\/([A-Za-z0-9_-]{16,64})(?:[/?#]|$)/.exec(t);
  if (m) return m[1];
  return DACHI_CARD_TOKEN_RE.test(t) ? t : null;
}

/**
 * When the card opens for a member: day 3, right after {inviter} became a dachi (D04-S005c sets users.dachi_at, and the
 * ダチ talk — 「ダチとの声のやりとり」 — opens with it). From day 4 on it is open anyway (an account from before dachi_at
 * existed, or one that skipped ahead, still has it).
 */
export function oboloCardOpen(me: { journeyDay: number; dachiAt?: string | Date | null } | null | undefined): boolean {
  if (!me) return false;
  return me.journeyDay > 3 || (me.journeyDay === 3 && !!me.dachiAt);
}

/** someone on a card: their name and their space look (the NEO look, its round icon when made) */
export interface OboloCardPerson extends DachiView {
  icon?: string | null;
}
/** GET /dachi/card: your own card */
export interface OboloCardView {
  token: string;
  owner: OboloCardPerson;
}
/**
 * GET /dachi/card/:token — what the one who opened a card sees.
 *  - open: they can press 〔ダチになる〕
 *  - sent: they did; the owner has yet to answer
 *  - dachi: they already are
 *  - later: the owner said 〔ことわる〕 not long ago (no reason is shown)
 *  - mine: it is your own card
 */
export interface OboloCardPeek {
  owner: OboloCardPerson;
  state: 'open' | 'sent' | 'dachi' | 'later' | 'mine';
}
/** a request waiting for the card's owner */
export interface OboloCardAsk {
  id: string;
  who: OboloCardPerson;
  at: string;
}
