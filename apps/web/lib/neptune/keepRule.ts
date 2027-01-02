/**
 * Keep on a floating game shell, as on Jupiter (owner 2027-01-02): opening the shell starts a 3 s count; when it ends the game is kept by itself.
 * Pressing あそぶ makes the count wait; the game is then kept when the shell closes. A swipe before playing throws the game away (nothing kept).
 * Pure, so the shared card rules can reuse or replace it.
 */
export const KEEP_AFTER_SEC = 3;
export type KeepState = { t: number; played: boolean; thrown: boolean; kept: boolean };
export type KeepEvent = { type: 'open' } | { type: 'tick'; dt: number } | { type: 'play' } | { type: 'swipe' } | { type: 'close' };
export const keepStart = (): KeepState => ({ t: 0, played: false, thrown: false, kept: false });
/** returns the next state and whether the game is kept by THIS event */
export function keepStep(s: KeepState, e: KeepEvent): { state: KeepState; keep: boolean } {
  if (s.kept || s.thrown) return { state: s, keep: false };
  switch (e.type) {
    case 'open': return { state: keepStart(), keep: false };
    case 'tick': { if (s.played) return { state: s, keep: false }; const t = s.t + e.dt; return t >= KEEP_AFTER_SEC ? { state: { ...s, t, kept: true }, keep: true } : { state: { ...s, t }, keep: false }; }
    case 'play': return { state: { ...s, played: true }, keep: false };
    case 'swipe': return { state: { ...s, thrown: true }, keep: false };
    case 'close': return s.played ? { state: { ...s, kept: true }, keep: true } : { state: s, keep: false };
  }
}
