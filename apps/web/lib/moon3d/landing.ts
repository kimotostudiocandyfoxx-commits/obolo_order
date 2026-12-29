/**
 * The ROCKET'S EXIT on Jupiter (owner 2026-12-29): after the animal has stepped out the rocket is in the way, so it SINKS INTO THE GROUND while the same brush strokes the plaza uses for a vanishing figure
 * (components/meadow/plazaFx.ts playVanish) peel it away. Pure timeline (tested); the play is components/meadow/rocketLanding.ts.
 *   0 .. DUR   the hull sinks (smoothstep, no bounce) at its FULL size (no shrinking; the part under the floor is clipped by the ground plane); the strokes burst FROM THE GROUND round its footprint at `strokeAt` times from the base upward (one stroke band per entry, a puff of cloud at the first)
 */
export const VANISH = { DUR: 2.1, strokeAt: [0.0, 0.12, 0.25, 0.38, 0.52, 0.66, 0.8, 0.95] as readonly number[] } as const;
/** the strokes are BIG and many (owner 2026-12-29: 「もっと大きくでかくたくさん」): each burst is 3.2x the plaza's stroke size, 2.2x the count, spread 7x round the rocket (the plaza's own vanish family, flat paint, no glow) */
export const VANISH_BIG = { scale: 3.2, count: 2.2, spread: 7 } as const;
/** the APPEAR of the departing rocket (the same strokes the other way: they sweep up from the floor and build it) */
export const APPEAR = { DUR: 1.8, strokeAt: [0.0, 0.2, 0.4, 0.6] as readonly number[], area: 6, count: 3 } as const;
/** the rocket RISES out of the floor at FULL size (owner 2026-12-29: no scaling): the fraction of its own height it is still below the ground, 1 -> 0 over APPEAR.DUR (smooth, no overshoot above the floor); the part under the floor is clipped away */
export const appearBelow = (t: number): number => { const x = Math.min(1, Math.max(0, t / APPEAR.DUR)); return SINK_H * (1 - x * x * (3 - 2 * x)); };
/** how far down (in rocket heights) it must go to be entirely under the ground */
export const SINK_H = 1.05;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** k = progress 0..1, sink = how far down (in rocket heights, 1 = fully under the ground) */
export const vanishPose = (t: number): { k: number; sink: number } => { const k = Math.min(1, Math.max(0, t / VANISH.DUR)); return { k, sink: SINK_H * sm(Math.max(0, (k - 0.1) / 0.9)) }; };
