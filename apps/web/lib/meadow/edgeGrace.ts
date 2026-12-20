/**
 * The forgiving plaza edge (owner 12/19: brushing the edge by mistake lifted you straight into the big sky). Pushing out past the rim
 * starts a GRACE: the flier slows (to ~35 %), the edge mist thickens, the wind rises; for about 1.5 s you can turn back (stop pushing
 * outward, or come back in) and nothing happens. Still out at the end: the lift-off commits. Reduced motion: a shorter 0.8 s grace and no
 * slow-down drift. Pure, tested (edgeGrace.test.ts). Lab: ?edgeGrace=<ms> (1000-2000), ?edgeGrace=off (the old instant lift-off).
 */
export const EDGE_GRACE_S = 1.5;
export const EDGE_GRACE_CALM_S = 0.8;
/** the flier's speed at the depth of the grace */
export const EDGE_SLOW = 0.35;

export type EdgeGrace = {
  /** seconds pushed out in a row (the commit timer; back to 0 on a turn back) */
  t: number;
  /** the feedback level 0..1 (mist, camera, wind, sway): follows t up, eases down after a turn back */
  v: number;
  phase: 'in' | 'grace' | 'commit';
};
export const edgeGraceStart = (): EdgeGrace => ({ t: 0, v: 0, phase: 'in' });

/** the grace in seconds from the lab flag (null = off, the old instant lift-off) */
export function edgeGraceSeconds(search: string, reduced = false): number | null {
  const q = new URLSearchParams(search).get('edgeGrace');
  if (q === 'off' || q === '0') return null;
  if (reduced) return EDGE_GRACE_CALM_S;
  const ms = q == null ? NaN : Number(q);
  return Number.isFinite(ms) ? Math.min(2, Math.max(1, ms / 1000)) : EDGE_GRACE_S;
}

export function stepEdgeGrace(g: EdgeGrace, out: boolean, dt: number, graceS: number): EdgeGrace {
  if (g.phase === 'commit') return g;
  if (out) {
    const t = g.t + dt;
    if (t >= graceS) return { t, v: 1, phase: 'commit' };
    return { t, v: Math.max(g.v, t / graceS), phase: 'grace' };
  }
  // turned back: the timer is cancelled at once (no flight), the feedback fades out over ~0.4 s
  return { t: 0, v: Math.max(0, g.v - dt / 0.4), phase: 'in' };
}

const smooth = (x: number) => x * x * (3 - 2 * x);
/** the flier's speed factor: eases down to EDGE_SLOW over the first half of the grace (reduced motion: no slow-down) */
export const edgeSpeedOf = (g: EdgeGrace, reduced = false): number => (reduced ? 1 : 1 - (1 - EDGE_SLOW) * smooth(Math.min(1, g.v * 2)));
