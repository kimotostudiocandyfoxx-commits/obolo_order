import { canVisit, lockedNote, mockPlazaProvider, othersPlazaName, plazaNameOf, type PlazaProvider } from './plazas';

/**
 * Flying to another user's plaza (ユアツリー; RULEBOOK R-PLAY-13, design/spec/visit-plaza.md): a tiny pure state machine, no DOM.
 *   home / at a plaza --tapMini(user)--> going (the Van Gogh wipe covers) --covered--> at that plaza (guest)
 *   at a plaza --home (HUD home icon)--> going --covered--> home (own plaza)
 *   anywhere --goto(user | null) (browser back / forward, the edge swipe: one step along the chain)--> going --covered--> there
 * Plaza to plaza endlessly: every user has a plaza (lib/planet/plazas.ts), so every hop can lead on (owner 12/19).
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
  /** the browser's back / forward (the edge swipe): straight to that step of the chain (null = home); a lock still holds */
  | { t: 'goto'; userId: string | null }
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
    case 'goto': {
      if (going(s) || e.userId === s.at) return { s, fx: {} };
      if (e.userId !== null && !canVisit(provider.get(e.userId, planet)).ok) return { s, fx: {} };
      return { s: { at: s.at, to: e.userId }, fx: { wipe: true } };
    }
    case 'covered':
      if (!going(s)) return { s, fx: {} };
      return { s: { at: s.to ?? null }, fx: { arrive: s.to ?? null } };
  }
}

/**
 * The visit context the planet warp reads (owner 12/19): while you stand in someone's plaza, warping to another planet takes you to THAT
 * user's plaza on the chosen planet (their マイ＜惑星名＞ there, the lock rule applies); at home it is your own plaza there. MeadowLab sets it
 * on every arrival. HOME always returns to the viewer's own plaza.
 */
let host: string | null = null;
export const setVisitContext = (h: string | null) => void (host = h);
export const visitContext = (): string | null => host;
/** where a warp to `planet` lands: { plaza: host id | null (own), search: the ?plaza= query part, banner } or a calm note when locked */
export function warpDestination(planet: string, provider: PlazaProvider = mockPlazaProvider, h: string | null = host): { plaza: string | null; search: string; banner: string } | { note: string } {
  if (!h) return { plaza: null, search: '', banner: plazaNameOf(planet) };
  const p = provider.get(h, planet);
  const ok = canVisit(p);
  if (!p || !ok.ok) return p ? { note: lockedNote(p) } : { plaza: null, search: '', banner: plazaNameOf(planet) };
  return { plaza: p.userId, search: `plaza=${encodeURIComponent(p.userId)}`, banner: othersPlazaName(p.displayName, planet) };
}
/** the names the planet warp (lib/planet/warp.ts) uses for the same context */
export const currentHost = visitContext;
export const setCurrentHost = setVisitContext;
export const visitPlanet = (planet: string, provider: PlazaProvider = mockPlazaProvider) => warpDestination(planet, provider);
