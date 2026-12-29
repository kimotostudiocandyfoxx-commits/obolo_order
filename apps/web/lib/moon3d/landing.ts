/**
 * The ROCKET'S EXIT on Jupiter (owner 2026-12-29): after the animal has stepped out the rocket is in the way, so it SINKS INTO THE GROUND while the same brush strokes the plaza uses for a vanishing figure
 * (components/meadow/plazaFx.ts playVanish) peel it away. Pure timeline (tested); the play is components/meadow/rocketLanding.ts.
 *   0 .. DUR   the hull sinks (smoothstep, no bounce) and shrinks a little; strokes burst at `strokeAt` times from the base upward (one stroke band per entry, a puff of cloud at the first)
 */
export const VANISH = { DUR: 1.5, strokeAt: [0.0, 0.18, 0.36, 0.54] as readonly number[], SHRINK: 0.35 } as const;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** k = progress 0..1, sink = how far down (in rocket heights, 1 = fully under the ground) */
export const vanishPose = (t: number): { k: number; sink: number } => { const k = Math.min(1, Math.max(0, t / VANISH.DUR)); return { k, sink: 1.05 * sm(Math.max(0, (k - 0.1) / 0.9)) }; };
