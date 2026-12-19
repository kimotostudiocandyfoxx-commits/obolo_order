import { canVisit, lockedNote, type PlazaProvider } from './plazas';

/**
 * Flying to another user's plaza (ユアツリー; RULEBOOK R-PLAY-13, design/spec/visit-plaza.md): a tiny pure state machine, no DOM.
 *   home / at a plaza --tapMini(user)--> going (the Van Gogh wipe covers) --covered--> at that plaza (guest)
 *   at a plaza --home (HUD home icon, browser back / edge swipe)--> going --covered--> home (own plaza)
 * The work on the card is KEPT when the visit starts unless it was swiped away first (auto-keep, R-PLAY-02): `keep` says so.
 * A plaza locked to ダチのみ (R-DATA-16) for a non-friend: no visit, a calm note instead.
 */
export type CardPhase = 'settle' | 'keep' | 'dismiss' | 'gone';
export type VisitState = {
  /** whose plaza is shown: null = the viewer's own */
  at: string | null;
  /** a wipe is running toward `to` (undefined = idle) */
  to?: string | null;
};
export type VisitEvent =
  | { t: 'tapMini'; userId: string; card: CardPhase }
  | { t: 'home' }
  | { t: 'covered' };
export type VisitEffects = { wipe?: boolean; keep?: boolean; note?: string; arrive?: string | null };

export const visitStart = (at: string | null = null): VisitState => ({ at });
export const going = (s: VisitState) => s.to !== undefined;

export function visitStep(s: VisitState, e: VisitEvent, provider: PlazaProvider, planet: string): { s: VisitState; fx: VisitEffects } {
  switch (e.t) {
    case 'tapMini': {
      if (going(s)) return { s, fx: {} };
      const p = provider.get(e.userId, planet);
      const ok = canVisit(p);
      if (!ok.ok) return { s, fx: p && ok.reason === 'friends' ? { note: lockedNote(p) } : {} };
      // the work on the card is kept as the visit starts (unless swiped away, or already kept)
      const keep = e.card === 'settle';
      // already standing in their plaza: nothing to fly to (the card's keep still applies)
      if (p!.userId === s.at) return { s, fx: { keep } };
      return { s: { at: s.at, to: p!.userId }, fx: { wipe: true, keep } };
    }
    case 'home':
      if (going(s) || s.at === null) return { s, fx: {} };
      return { s: { at: s.at, to: null }, fx: { wipe: true } };
    case 'covered':
      if (!going(s)) return { s, fx: {} };
      return { s: { at: s.to ?? null }, fx: { arrive: s.to ?? null } };
  }
}
