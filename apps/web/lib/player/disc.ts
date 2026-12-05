/**
 * Client 2026-12-05: the Mercury player's floating record spins while the song plays; on pause it eases back upright
 * (the jacket never stops upside down), and on play it spins on from there.
 */

/** degrees a second while playing (one turn in 9 s) */
export const DISC_SPEED = 360 / 9;
/** the ease back upright on pause, in ms */
export const DISC_SETTLE_MS = 600;

/** the angle reached after `ms` of playing from `from` (kept in 0..360) */
export function spinOn(from: number, ms: number): number {
  return (((from + (DISC_SPEED * ms) / 1000) % 360) + 360) % 360;
}

/** where a paused disc settles: the nearer upright (0 or 360) — the short way round */
export function uprightTarget(angle: number): number {
  const a = ((angle % 360) + 360) % 360;
  return a > 180 ? 360 : 0;
}

/** the angle at `t` (0..1) of the ease from `from` to its upright target (ease-out cubic) */
export function settleAt(from: number, t: number): number {
  const a = ((from % 360) + 360) % 360;
  const to = uprightTarget(a);
  const k = Math.min(1, Math.max(0, t));
  const e = 1 - Math.pow(1 - k, 3);
  return a + (to - a) * e;
}
