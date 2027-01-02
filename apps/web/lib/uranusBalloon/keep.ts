/**
 * Keeping a fresh work outside, as on Jupiter (owner 2027-01-02; components/meadow/cutin/MeadowTapCard.tsx): tap = the work comes near; 3 s later Bluena keeps it by itself (2 s with reduced motion); a tap keeps at once; going on (another work, the ground, a door) keeps too; only a SWIPE throws it
 * away. Uranus: a slow drag turns the 3D work and the count waits while the finger is on it; a quick flick is the swipe. Pure, tested. (The shared card takes this over when it is there.)
 */
export const KEEP_SEC = 3, KEEP_CALM_SEC = 2, FLY_SEC = 0.55;
export type Held = { age: number; /** open = being looked at; keep = flying to Bluena; away = thrown away */ phase: 'open' | 'keep' | 'away'; t: number; dx: number; dy: number };
export const hold = (): Held => ({ age: 0, phase: 'open', t: 0, dx: 0, dy: 0 });
/** a flick: short, far and fast; everything else on the work is turning it */
export const isFlick = (dx: number, dy: number, ms: number): boolean => { const d = Math.hypot(dx, dy); return d > 40 && ms < 280 && d / Math.max(1, ms) > 0.45; };
/** one step of time; 'keep' = keep it now, 'gone' = its flight is over */
export function stepHeld(h: Held, dt: number, o: { finger: boolean; calm: boolean }): 'keep' | 'gone' | null {
  if (h.phase !== 'open') { h.t += dt; return h.t >= (o.calm ? 0.2 : FLY_SEC) ? 'gone' : null; }
  if (!o.finger) h.age += dt; if (h.age < (o.calm ? KEEP_CALM_SEC : KEEP_SEC)) return null; h.phase = 'keep'; h.t = 0; return 'keep';
}
