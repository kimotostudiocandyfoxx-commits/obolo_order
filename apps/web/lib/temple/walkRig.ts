/**
 * The temple walker's skeletal drive (owner 2026-12-28: compare two ways the animal walks in the temple). Pure maths, no three.js: the world (components/temple/templeWorld.ts) calls `step` once per frame
 * and hands the result to the rig (rig.setMoveSpeed / rig.setTurnRate). Three variants, all selectable in the same build (?walk=A|B|C, default C, owner 2026-12-29: A a little too big, B too small, "chokochoko" feet like B):
 *  A  "Moon pace": the figure is drawn K times larger (K = the area's speed factor, hall.ts speedKOf) while the world speed stays the same, so the figure walks at the Moon's pace in FIGURE HEIGHTS per second
 *     (walk 1.38, run 2.1 = the Moon's 1.74 / 2.67 world units/s over its 1.257 hero: the clips' natural range, planted feet) and the ground still scrolls at the Moon's ON-SCREEN speed (the speed factor was measured against exactly that).
 *  C  "chokochoko" (the default): the figure is drawn about 1.45 x (hall; capped at 1.5 at the gate) = a little smaller than A, the world speed is unchanged, and the gait keeps B's quick small feet: the rig's gait scale (animal3d-rig gait.ts `gs`)
 *     makes the cadence and the walk -> run mix follow the speed in natural-size heights (v * scale = B's numbers: 3.45 Hz walking / 5.25 Hz running in the hall), so the hops are 1 / scale as long in figure heights (the same stride in world units as B) and the feet stay planted.
 *  B  "scurry": the figure keeps its size, the world speed is unchanged (hall 2.5 / 3.8, gate 3.3 / 5.0 figure heights/s walking / running in the overhead view): the clips are driven at those heights per second
 *     (the cadence is capped at 6.5 cycles/s, so the stride gets short and the feet skate a little at the top).
 */
export type WalkVariant = 'A' | 'B' | 'C';
export const WALK_DEFAULT: WalkVariant = 'C';
/** ?walk=A|B|C (anything else: the default) */
export function walkVariantOf(search: string): WalkVariant {
  const v = new URLSearchParams(search).get('walk');
  return v && /^b$/i.test(v) ? 'B' : v && /^a$/i.test(v) ? 'A' : v && /^c$/i.test(v) ? 'C' : WALK_DEFAULT;
}
/** how many times larger than the hero's own height the figure is drawn (A: the area's speed factor, B: 1) */
export const figureScaleOf = (v: WalkVariant, speedK: number): number => (v === 'A' ? Math.min(A_SCALE_MAX, Math.max(1, speedK)) : v === 'C' ? Math.min(C_SCALE_MAX, Math.max(1, speedK * C_OF_A)) : 1);
/** C = a little smaller than A: 5/6 of A's scale (hall 1.8 -> 1.5, hero about 172 px of the 844 px screen against A's 207), capped at 1.5 at the gate (A's cap was 1.8) */
export const C_OF_A = 0.8333;
export const C_SCALE_MAX = 1.5;
/** the rig's gait scale: C keeps the clips' cadence of the natural-size figure (B's quick feet); A and B play the clips as they are */
export const gaitScaleOf = (v: WalkVariant, speedK: number): number => (v === 'C' ? figureScaleOf(v, speedK) : 1);
/** the gate's K (2.36) would draw the figure 33 % of the screen high (285 px of 844: recorded, walk-A-gate-dog.webm); capped at the hall's 1.8 (207 px, 24.5 %): there A walks at 1.8 instead of 1.38 heights/s */
export const A_SCALE_MAX = 1.8;
// The collision radius stays WALKER_R in both variants (a larger one would close the gaps between the booth, the desks and the walls: see walkRig.test.ts); in A the drawn figure overlaps solids a little more.

export const wrapPi = (a: number): number => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export type DriveOut = {
  /** the world speed in FIGURE heights per second (what rig.setMoveSpeed takes) */
  v: number;
  /** the yaw rate (rad/s, + = turning left), smoothed: rig.loco.setTurnRate */
  omega: number;
};
/** The per-frame bookkeeping between the world's walker (speed in units/s, yaw in rad) and the rig's inputs. */
export class WalkDriver {
  private yaw: number | null = null;
  omega = 0;
  /** the yaw-rate smoothing (1/s) and its clamp (rad/s) */
  constructor(private o: { rate?: number; maxOmega?: number } = {}) {}
  /** `figH` = the drawn figure's height in world units */
  step(dt: number, speedU: number, yaw: number, figH: number): DriveOut {
    dt = Math.min(0.1, Math.max(0, dt));
    const maxW = this.o.maxOmega ?? 7;
    if (this.yaw === null || dt <= 0) this.omega = 0;
    else {
      const raw = Math.max(-maxW, Math.min(maxW, wrapPi(yaw - this.yaw) / dt));
      this.omega += (raw - this.omega) * (1 - Math.exp(-(this.o.rate ?? 16) * dt));
    }
    this.yaw = yaw;
    return { v: speedU / Math.max(1e-6, figH), omega: Math.abs(this.omega) < 0.02 ? 0 : this.omega };
  }
  reset() { this.yaw = null; this.omega = 0; }
}

/** The cadence (cycles/s) the rig will use at v heights/s (gait.ts: f = max(0.95 + 0.7 v, v duty / (2 Smax)) capped at 6.5): the number the report quotes; `strideLimited` = v is past what a natural stride covers */
export const CADENCE_CAP = 6.5;
export const naturalCadence = (v: number): number => Math.min(CADENCE_CAP, 0.95 + 0.7 * v);
