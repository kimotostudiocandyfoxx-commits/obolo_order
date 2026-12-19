/**
 * The cinematic way into and out of Showtime (owner 2026-12-19, `?showenter=dive|old`, default dive; reduced motion = the old cross fade).
 *
 *   in   1  the plaza camera pushes in on the sofa / seat (MeadowCanvas view.diveCam, ~0.65 s) while painted strokes in the planet's palette
 *           sweep in round the edges (components/showtime/DiveStrokes)
 *        2  hand-off: the Showtime stage (the same plaza, blurred later) starts at exactly that close camera (`handoffPose`), the plaza closes
 *        3  the stage camera swings round the seat and sinks into the seated eye (`divePose`, ~1.2 s), the field of view opening from the
 *           plaza's to the seat's; the strokes peel away; the first post then flies in as before
 *   out  the reverse: the eye rises out of the seat and pulls back to the hand-off camera, strokes sweep in, the plaza opens at that
 *        camera and pulls back to its own framing while the strokes peel away
 * Pure (tested in dive.test.ts): poses are plain arrays so the plaza (MeadowCanvas) and the stage (stageScene) share them.
 */
export type V3 = [number, number, number];
export type Pose = { pos: V3; look: V3; fov: number };
export type DiveMode = 'dive' | 'old';

export function diveModeOf(search: string, reduced: boolean): DiveMode {
  const v = new URLSearchParams(search).get('showenter');
  if (v === 'old' || reduced) return 'old';
  return 'dive';
}
/** ?diveslow=N: slow motion for the strips (lab only) */
export const diveSlowOf = (search: string) => Math.max(1, Number(new URLSearchParams(search).get('diveslow')) || 1);

/** the timings (ms) */
export const DIVE = { push: 650, swing: 1250, strokesIn: 600, strokesOut: 520, rise: 1000, pull: 700 };

/**
 * the close camera both scenes share at the hand-off: in front of the plaza camera's view of the seat (the plaza camera never turns, it
 * looks north, -z), above and a little south of the seat, looking down at its cushion. kind: the sofa is bigger than a tree seat.
 */
export function handoffPose(spot: { x: number; z: number }, kind: 'sofa' | 'seat', plazaFov: number): Pose {
  const d = kind === 'sofa' ? 8.2 : 6.6, h = kind === 'sofa' ? 5.6 : 4.6;
  return { pos: [spot.x, h, spot.z + d], look: [spot.x, kind === 'sofa' ? 0.9 : 0.8, spot.z], fov: plazaFov };
}

const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** the shortest signed turn from a to b (rad) */
export function turn(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * the stage camera between the hand-off (k = 0) and the seated eye (k = 1): it orbits the seat (the shortest way round) from the
 * hand-off side to behind the seat, the orbit radius shrinking into the eye and the height sinking to the eye's, while the look point
 * slides from the cushion to far ahead of the seat; the fov opens from the plaza's to the seat's. Eased in-out.
 */
export function divePose(k0: number, hand: Pose, seat: { x: number; z: number; fwd: [number, number] }, eye: V3, seatFov: number): Pose {
  const k = ease(Math.max(0, Math.min(1, k0)));
  const ax = hand.pos[0] - seat.x, az = hand.pos[2] - seat.z;
  const a0 = Math.atan2(ax, az), r0 = Math.hypot(ax, az);
  const ex = eye[0] - seat.x, ez = eye[2] - seat.z;
  // the eye sits a little behind the seat's middle: its own azimuth (or straight behind when it is at the middle)
  const r1 = Math.hypot(ex, ez);
  const a1 = r1 > 1e-3 ? Math.atan2(ex, ez) : Math.atan2(-seat.fwd[0], -seat.fwd[1]);
  // the orbit leads (a swing round the seat, ABOVE its back: never circling at cushion height), the radius closes in behind it, and the
  // height sinks into the eye last (sitting down)
  const ka = ease(Math.min(1, k0 * 1.25));
  const a = a0 + turn(a0, a1) * ka;
  const kr = ease(Math.max(0, Math.min(1, (k0 - 0.2) / 0.8)));
  const r = lerp(r0, r1, kr);
  const ky = ease(Math.max(0, Math.min(1, (k0 - 0.5) / 0.5)));
  const y = lerp(hand.pos[1], eye[1], ky) + Math.sin(Math.min(1, k0 / 0.6) * Math.PI) * 0.6;
  const pos: V3 = [seat.x + Math.sin(a) * r, y, seat.z + Math.cos(a) * r];
  // look: from the cushion to 10 ahead of the eye, along the seat's forward, at the eye's height minus a touch
  const far: V3 = [eye[0] + seat.fwd[0] * 10, eye[1] - 0.5, eye[2] + seat.fwd[1] * 10];
  const kl = ease(Math.max(0, Math.min(1, k0 / 0.8)));
  const look: V3 = [lerp(hand.look[0], far[0], kl), lerp(hand.look[1], far[1], kl), lerp(hand.look[2], far[2], kl)];
  return { pos, look, fov: lerp(hand.fov, seatFov, k) };
}
