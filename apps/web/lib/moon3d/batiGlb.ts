/**
 * The Moon Bati (owner's original look + small butterfly wings, Tripo model): constants and the pure wing-flap maths.
 * The model is public/lab/moon/bati-moon.glb: nodes `body`, `wingL`, `wingR` (each wing's origin is its hinge at the body, so a flap is an open/close swing about y).
 */
export const BATI_GLB = '/lab/moon/bati-moon.glb';
/** asset budget (tests): bytes and triangles of the GLB */
export const BATI_GLB_MAX_BYTES = 1_000_000;
export const BATI_GLB_MAX_TRIS = 1500;
/** the owner's spec: flap about +-15..20 degrees at 2..3 Hz; calmer when idle; reduced effects = static */
export const FLAP_AMP_MOVE = (17 * Math.PI) / 180, FLAP_AMP_IDLE = (7 * Math.PI) / 180;
export const FLAP_HZ_MOVE = 2.6, FLAP_HZ_IDLE = 1.7;
/** the wings' rest opening (radians) the swing is centred on */
export const FLAP_REST = (8 * Math.PI) / 180;
/** `move` 0..1 blends idle -> moving; `calm` (reduced effects) freezes the wings at rest */
export function flapParams(move: number, calm: boolean): { amp: number; hz: number } {
  if (calm) return { amp: 0, hz: 0 };
  const m = Math.max(0, Math.min(1, move));
  return { amp: FLAP_AMP_IDLE + (FLAP_AMP_MOVE - FLAP_AMP_IDLE) * m, hz: FLAP_HZ_IDLE + (FLAP_HZ_MOVE - FLAP_HZ_IDLE) * m };
}
/** the flap angle (radians) for a phase in cycles (t * hz accumulated, so a changing rate never jumps) */
export function flapAngle(phase: number, amp: number): number { return FLAP_REST + amp * Math.sin(phase * Math.PI * 2); }
/** smoothed 0..1 "moving" from a ground speed (avatar heights per second) */
export function moveAmount(speed: number): number { return Math.max(0, Math.min(1, speed / 1.2)); }

/** Bati's size in the Moon plaza as a multiplier of the old size (owner 12/21: smaller, so the remaining model flaws do not matter). ?batisize=0.33 (default) | 0.5 | 1. The tap hit circle is a fixed 46 px (TAP.pickPx), so a small Bati stays tappable on an iPad */
export const BATI_SIZE_DEFAULT = 0.33;
export function parseBatiSize(v: string | null | undefined): number {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) ? Math.max(0.2, Math.min(1.5, n)) : BATI_SIZE_DEFAULT;
}
/** the follow offset (behind-right of the hero) shrinks less than the body: a tiny Bati still keeps a readable distance */
export function batiOffsetScale(size: number): number { return 0.5 + 0.5 * size; }
