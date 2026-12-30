// The winged Bati (SATURN-EXPLORE-DESIGN 2): the pure maths of the wings. ONE scalar u (0 = absent .. 1 = open) drives everything: 0 -> 0.3 the jelly body bulges a little on both sides and a bud appears; 0.3 -> 1 the wings unroll from the bud (overshoot <= 8 %),
// settling 35 degrees above horizontal; sprout 0.9 s, fold-back 0.8 s (reverse order). Flap +-14 degrees at 0.8 Hz while steering, +-4 in a glide; reduced motion = a 0.4 s fade, no flap, no squash. No three.js here.
export const WING = { sproutSecs: 0.9, foldSecs: 0.8, reducedSecs: 0.4, restDeg: 35, overshoot: 0.08, flapDeg: 14, glideDeg: 4, flapHz: 0.8, budAt: 0.3, bulge: 0.06, maxPitchDeg: 8, maxBankDeg: 10 } as const;
export type WingState = { u: number; target: 0 | 1 };
export const createWings = (open = false): WingState => ({ u: open ? 1 : 0, target: open ? 1 : 0 });
export const setWings = (w: WingState, open: boolean) => { w.target = open ? 1 : 0; };
/** advance u toward the target: linear in time (the shaping is in the curves below) */
export function stepWings(w: WingState, dt: number, reduced = false): WingState {
  const secs = reduced ? WING.reducedSecs : w.target ? WING.sproutSecs : WING.foldSecs, k = dt / secs;
  w.u = w.target > w.u ? Math.min(1, w.u + k) : Math.max(0, w.u - k); return w;
}
const sm = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
export type WingShape = { visible: boolean; /** the bud's scale 0..1 */ bud: number; /** how far the petals have unrolled, 0..1+overshoot */ open: number; /** the jelly body's side bulge (scale added to x) */ bulge: number; /** the lift angle of the wing above horizontal (rad) */ lift: number; /** material opacity (the reduced path fades) */ alpha: number };
export function wingShape(u: number, reduced = false): WingShape {
  const c = Math.max(0, Math.min(1, u));
  if (reduced) return { visible: c > 0.001, bud: 0, open: 1, bulge: 0, lift: (WING.restDeg * Math.PI) / 180, alpha: sm(c) };
  const bud = sm(c / WING.budAt), unroll = sm((c - WING.budAt) / (1 - WING.budAt));
  // an ease-out with a small overshoot that settles back to exactly 1 at u = 1
  const over = unroll * (1 + WING.overshoot * Math.sin(Math.PI * unroll) * (1 - unroll) * 4);
  const bulge = WING.bulge * Math.sin(Math.PI * Math.min(1, c / 0.6)) * (c < 0.6 ? 1 : 0);
  return { visible: c > 0.001, bud: c < WING.budAt ? bud : 1, open: Math.min(1 + WING.overshoot, over), bulge, lift: (WING.restDeg * Math.PI) / 180 * Math.min(1 + WING.overshoot, over), alpha: 1 };
}
/** the flap angle (rad, added to the lift): amplitude from a glide (+-4) to a full flap (+-14) with steering x speed, none when reduced or not open */
export function flapAngle(time: number, u: number, drive: number, reduced = false): number {
  if (reduced || u < 0.999) return 0; const k = Math.max(0, Math.min(1, drive)), amp = (WING.glideDeg + (WING.flapDeg - WING.glideDeg) * k) * (Math.PI / 180);
  return amp * Math.sin(Math.PI * 2 * WING.flapHz * time);
}
/** the pose of the whole trike in flight: pitch (nose up on a climb) <= 8 degrees, bank into a turn <= 10 degrees; the camera never rolls (its horizon stays level) */
export function flightPose(climb: number, turn: number): { pitch: number; bank: number } {
  const d = Math.PI / 180; return { pitch: Math.max(-WING.maxPitchDeg, Math.min(WING.maxPitchDeg, climb * WING.maxPitchDeg)) * d, bank: Math.max(-WING.maxBankDeg, Math.min(WING.maxBankDeg, turn * WING.maxBankDeg)) * d };
}
/** the record-disc wheels in flight: they spin at 20 % rate and tuck 6 degrees forward (u = how winged the trike is) */
export const wheelSpinScale = (u: number) => 1 - 0.8 * Math.max(0, Math.min(1, u));
export const wheelTuck = (u: number) => (6 * Math.PI / 180) * Math.max(0, Math.min(1, u));
