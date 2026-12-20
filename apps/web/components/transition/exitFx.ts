/**
 * The skylight (top-floor window) exit's look: ?exitfx=new (default: the repainted window, the hinged swing (no latch) + drift, the plaza
 * camera coming down from the crown with paper strokes at the edges, components/transition/WindowHandoff) | old (the 1.45 s glide and the
 * full ink wipe). Owner 12/19.
 */
export type ExitFx = 'new' | 'old';
export const exitFxOf = (search: string): ExitFx => (new URLSearchParams(search).get('exitfx') === 'old' ? 'old' : 'new');
export const exitFx = (): ExitFx => (typeof window === 'undefined' ? 'new' : exitFxOf(window.location.search));
/** the room cinematic's length (lab ?cinems= stretches it for frame captures) */
export const cineMs = (): number => {
  const q = typeof window === 'undefined' ? null : Number(new URLSearchParams(window.location.search).get('cinems'));
  return q || (exitFx() === 'new' ? 1900 : 1450);
};
/** the daylight the window exit ends on (the rooms' DOM wash) and the plaza hand-off starts from: the same paint, so the cut is invisible */
export const DAY_WASH = 'linear-gradient(180deg,#8fc3f2 0%,#cfe2f6 55%,#fde6c8 100%)';
/** the rooms' wash timing: new = the last fifth (the push through shows), old = the last third */
export const washAnim = (name: string, ms: number) => (exitFx() === 'new' ? `${name} ${ms * 0.2}ms ${ms * 0.8}ms ease-in both` : `${name} ${ms * 0.34}ms ${ms * 0.66}ms ease-in both`);
