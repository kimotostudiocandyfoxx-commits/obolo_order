// The take-off ramp and the take-off / landing cutscenes (SATURN-EXPLORE-DESIGN 1.2, 2): pure functions of time in the RAMP FRAME (l = distance along the ramp's outward direction from its arch, lat = sideways, y = height). The scene maps the frame to the world.
// TAKEOFF ~2.6 s: the trike passes the arch -> wings sprout on the flat -> speed up -> up the rising end -> a climb arc -> the brush veil. LANDING is the reverse in space: it glides in from outside, touches the ramp, wings fold, rolls to a stop.
import { WING } from './wings';

export const RAMP = {
  /** the arch (the tonearm-gate arch at the start of the launch strip) */ arch: 0, flat: 14, /** the end of the strip */ length: 40, rise: 3.6, width: 7,
} as const;
/** My Saturn's edge is a CLIFF (rails + clouds, no falling) at this radius from the centre; the trike stops softly at `EDGE_STOP`. THREE permanent take-off ramps jut out of it (owner 2026-12-30), centre / left / right on the far (north, -z) side, each
 *  a record-road ramp of the bridge's parametrised piece. The ramp frame: `at` = the arch on the cliff edge, `dir` = outward (radial). Positions are outside every record rim (records reach 38 + 8 = 46 from the centre). */
export const CLIFF = { edge: 112, stop: 106, railH: 1.1 } as const;
export type RampSpec = { id: 'centre' | 'left' | 'right'; at: { x: number; z: number }; dir: { x: number; z: number }; heading: number };
const mkRamp = (id: RampSpec['id'], angDeg: number): RampSpec => { const a = (-90 + angDeg) * Math.PI / 180, dx = Math.cos(a), dz = Math.sin(a); return { id, at: { x: dx * (CLIFF.edge - RAMP.flat - 2), z: dz * (CLIFF.edge - RAMP.flat - 2) }, dir: { x: dx, z: dz }, heading: Math.atan2(dx, dz) }; };
export const RAMPS: readonly RampSpec[] = [mkRamp('left', -38), mkRamp('centre', 0), mkRamp('right', 38)];
/** which ramp to land on when you come back from the sky: by where you were over the field (left of the launch point, right of it, or in the middle) */
export const rampForSkyX = (x: number): RampSpec['id'] => (x < -40 ? 'left' : x > 40 ? 'right' : 'centre');
/** the ramp nearest to a point (the とびたつ button drives to it) */
export const nearestRamp = (x: number, z: number): RampSpec => RAMPS.reduce((b, r) => (Math.hypot(r.at.x - x, r.at.z - z) < Math.hypot(b.at.x - x, b.at.z - z) ? r : b), RAMPS[0]);
/** the soft stop at the cliff: the radius is held at `stop` (the trike slows to a halt there; the button is usable) */
export const clampToCliff = (x: number, z: number): { x: number; z: number; hit: boolean } => { const r = Math.hypot(x, z); if (r <= CLIFF.stop || RAMPS.some((q) => onRampMouth(q, x, z))) return { x, z, hit: false }; const k = CLIFF.stop / r; return { x: x * k, z: z * k, hit: true }; };
/** is a world point on a ramp's strip (the way out through the cliff rail is open only there)? */
export const onRampMouth = (r: RampSpec, x: number, z: number): boolean => { const dx = x - r.at.x, dz = z - r.at.z, l = dx * r.dir.x + dz * r.dir.z, lat = -dx * r.dir.z + dz * r.dir.x; return l > -12 && Math.abs(lat) <= RAMP.width / 2 + 0.5; };
/** the ramp surface height at l (flat, then a smooth rise to the end) */
export function rampY(l: number): number { if (l <= RAMP.flat) return 0; const t = Math.min(1, (l - RAMP.flat) / (RAMP.length - RAMP.flat)); return RAMP.rise * t * t; }
export const rampSlope = (l: number) => { if (l <= RAMP.flat || l >= RAMP.length) return 0; const t = (l - RAMP.flat) / (RAMP.length - RAMP.flat); return (2 * RAMP.rise * t) / (RAMP.length - RAMP.flat); };

export const TAKEOFF = { secs: 3.3, sproutAt: 0.1, leaveAt: 2.3, climb: 14, veilFrom: 2.7, startL: -8, startSpeed: 10, endSpeed: 28 } as const;
export type CutPose = { l: number; y: number; /** nose pitch (rad, + = nose up) */ pitch: number; speed: number; /** the wing scalar target time: u 0..1 */ u: number; veil: number; /** camera pull 0..1 (the chase camera backs off and rises) */ pull: number; done: boolean };
/** the take-off at time t (0 .. secs) */
export function takeoffAt(t: number, reduced = false): CutPose {
  const T = TAKEOFF, c = Math.max(0, Math.min(T.secs, t));
  // the run: from the pre-arch point to the ramp's end, accelerating (about 10 -> 28 u/s), then on through the air at the end speed
  const endL = RAMP.length - 1, a = Math.min(1, c / T.leaveAt), run = endL - T.startL; const l = c <= T.leaveAt ? T.startL + run * (0.55 * a + 0.45 * a * a) : endL + (c - T.leaveAt) * 28; const sp = c <= T.leaveAt ? (run * (0.55 + 0.9 * a)) / T.leaveAt : 28;
  const ground = rampY(l); const leave = Math.max(0, (c - T.leaveAt) / (T.secs - T.leaveAt));
  const y = ground + T.climb * leave * leave * (3 - 2 * leave) * 0.9 + 1.5 * leave; // lifts off the rising end and climbs
  const slope = rampSlope(l), pitch = Math.atan(slope) + (leave > 0 ? 0.14 * Math.sin(Math.PI * Math.min(1, leave)) + 0.08 : 0);
  const u = reduced ? (c > T.sproutAt ? Math.min(1, (c - T.sproutAt) / WING.reducedSecs) : 0) : c > T.sproutAt ? Math.min(1, (c - T.sproutAt) / WING.sproutSecs) : 0;
  const veil = reduced ? (c > T.secs - 0.6 ? Math.min(1, (c - (T.secs - 0.6)) / 0.6) : 0) : c > T.veilFrom ? Math.min(1, (c - T.veilFrom) / (T.secs - T.veilFrom)) : 0;
  return { l, y, pitch: Math.max(-0.3, Math.min(0.5, pitch)), speed: sp, u, veil, pull: Math.min(1, Math.max(0, (c - 0.8) / (T.secs - 0.8))), done: c >= T.secs - 1e-6 };
}
export const LANDING = { secs: 3.0, startL: 74, startY: 13, touchL: 22, foldAt: 1.6, stopL: 10, veilIn: 0.5 } as const;
/** the landing at time t: the trike comes in heading toward My Saturn (l decreasing), flies a glide, touches the ramp, folds the wings, rolls to stop. `l` here is still the ramp coordinate; the heading is reversed by the scene. */
export function landingAt(t: number, reduced = false): CutPose {
  const T = LANDING, c = Math.max(0, Math.min(T.secs, t)); const touchT = 1.7;
  let l: number, y: number, speed: number, pitch: number;
  if (c < touchT) { const k = c / touchT, e = k * k * (3 - 2 * k); l = T.startL + (T.touchL - T.startL) * (0.5 * k + 0.5 * e); y = rampY(l) + (T.startY * (1 - e)) ; speed = 17 - 5 * k; pitch = -0.12 * (1 - k) - rampSlope(l) * 0 ; }
  else { const k = (c - touchT) / (T.secs - touchT), e = 1 - (1 - k) * (1 - k); l = T.touchL + (T.stopL - T.touchL) * e; y = rampY(l); speed = 12 * (1 - e) + 0.2; pitch = Math.atan(rampSlope(l)) * -1; }
  const u = reduced ? Math.max(0, 1 - Math.max(0, c - T.foldAt) / WING.reducedSecs) : c < T.foldAt ? 1 : Math.max(0, 1 - (c - T.foldAt) / WING.foldSecs);
  const veil = reduced ? (c < 0.6 ? 1 - c / 0.6 : 0) : c < T.veilIn ? 1 - c / T.veilIn : 0;
  return { l, y, pitch, speed, u, veil, pull: Math.max(0, 1 - c / 2), done: c >= T.secs - 1e-6 };
}
/** ramp frame -> world (x, z) */
export const rampWorld = (r: RampSpec, l: number, lat = 0) => ({ x: r.at.x + r.dir.x * l - r.dir.z * lat, z: r.at.z + r.dir.z * l + r.dir.x * lat });
