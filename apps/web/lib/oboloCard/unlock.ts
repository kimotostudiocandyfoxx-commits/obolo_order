import { oboloCardOpen, type Me } from '@obolo/shared';

/**
 * When オボロカード opens (client 2026-11-29): day 3, right after {inviter} became a dachi — the new scene on the Moon
 * plaza (「やぁ！」, the telop 「{inviter}がダチになった」, the ダチ talk opens: D04-S005c sets Me.dachiAt) — and from
 * then on (shared oboloCard.ts oboloCardOpen).
 *
 * The story's import calls `introduceOboloCard({ line })` at that point with {bati}'s one-line introduction from the
 * script: every mounted OboloCardHost (the root layout has one) then shows the card sheet with that line on top.
 */
export const oboloCardUnlocked = (me: Pick<Me, 'journeyDay' | 'dachiAt'> | null | undefined) => oboloCardOpen(me);

export const OBOLO_CARD_EVENT = 'obolo:card-intro';
export interface OboloCardIntro {
  /** {bati}'s one line (from the script), shown above the card */
  line?: string;
  /** who says it (default: {bati}'s name) */
  speaker?: string;
}

/** the story's hook: show the card with {bati}'s introduction (no-op on the server) */
export function introduceOboloCard(intro: OboloCardIntro = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OboloCardIntro>(OBOLO_CARD_EVENT, { detail: intro }));
}
