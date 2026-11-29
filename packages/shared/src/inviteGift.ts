import { JOURNEY_DONE } from './journey';
import { isActiveMember, type MemberLike } from './membership';

/**
 * Client decision 2026-11-29 (story M-R355, SYS-S004 「招待状を、贈る」): an invitation is a gift. The inviter gives ¥88 —
 * a one-time Stripe payment, or 88 mana from their own balance (1 yen = 1 mana) — and that becomes the invited person's
 * first mana gem (STARTER_GEM_MANA, handed over by MONBAN on day 2 with the inviter's letter). Not a fee: a gift.
 * An unused invitation is never refunded automatically; the inviter may cancel it and gets INVITE_GIFT_MANA back as mana
 * (never money).
 */
export const INVITE_GIFT_JPY = 88;
export const INVITE_GIFT_MANA = 88;
/** how an invitation's gift was paid: Stripe (¥88), the inviter's mana, or the demo (no Stripe key: no charge, no refund) */
export type InviteGiftPaid = 'stripe' | 'mana' | 'demo';
/** what the inviter chooses on the invitation screen */
export type InviteGiftPay = 'stripe' | 'mana';

/**
 * Who may make invitations. 'order' (now): Obolo Order members only. 'residents': also those who finished the first
 * journey without taking the Eclipse (住人) — the one constant to change when that is decided.
 */
export type InviteOpenTo = 'order' | 'residents';
export const INVITE_OPEN_TO: InviteOpenTo = 'order';

/**
 * For a member who took the Eclipse after the first journey was already done (a resident coming back), invitations
 * open the day after: the server keeps that moment as story key `sys.invite_from` (ISO time) when the order is made.
 */
export const INVITE_FROM_KEY = 'invite_from';

export interface InviteGateState extends MemberLike {
  journeyDay: number;
  /** Me.story (the `sys.*` keys) or the raw onboarding JSON; only `sys.invite_from` is read */
  story?: Record<string, string> | null;
}

/**
 * The one rule for "may this person make invitations now" (the web hides the screen, the API refuses with
 * INVITE_NOT_YET): from the day after the Eclipse — the first journey day after the Sun day (journeyDay past the
 * Eclipse day), or for an Eclipse taken later, from `sys.invite_from` on. Default: Obolo Order members only.
 */
export function canInvite(s: InviteGateState | null | undefined, now: Date = new Date(), openTo: InviteOpenTo = INVITE_OPEN_TO): boolean {
  if (!s || s.journeyDay < JOURNEY_DONE) return false;
  if (isActiveMember(s)) {
    const from = s.story?.[`sys.${INVITE_FROM_KEY}`];
    const at = from ? Date.parse(from) : NaN;
    return Number.isNaN(at) || now.getTime() >= at;
  }
  // a resident (never took the Eclipse, or the subscription ended) only when the rule is widened
  return openTo === 'residents';
}
