// My Record's house INTERIOR (owner-approved concept saturnIN1; 2026-12-30 owner: a TRIKE RIDE up the helix, not a camera scroll).
// Pure maths (no three.js): the helix, the ride model (drag -> target -> a speed/yaw-capped ride, picked-up orbs, jump-to-plaque) and the chase camera. The scene is components/saturn/interiorWorld.ts, the screen HouseInterior.tsx.
import type { GenreId } from './config';

export type OwnVoice = { id: string; genre: GenreId; /** the voice's own text (always shown with it) */ text: string | null; durationSec: number; /** epoch ms */ postedAt: number; mediaUrl: string };

export const IN = {
  /** the lane's centre radius / width, the wall radius: WIDE, so the constant turning is gentle (owner: no sharp constant turns) */ laneR: 13, laneW: 4.4, wallR: 19.6,
  /** orbs per full turn (~6.8 u apart), the climb per turn (a ~5 degree slope) */ perTurn: 12, dyTurn: 7.5,
  /** angle of orb 0 (the lane goes counter-clockwise seen from above) */ a0: -0.9,
  /** the camera: how far behind the bike (u along the lane), how high above the lane, the look-ahead (u) and how high the look point is (the bike then sits in the lower third) */ camBack: 7.4, camOut: 0.6, camUp: 3.4, lookAhead: 10, lookIn: 0.9, lookUp: 1.9, fov: 58,
  /** the camera's yaw follows the bike with this lag (1/s) */ yawLag: 3.0,
  /** drag: pixels per orb */ pxPerOrb: 120,
  /** the ride: the heading rate cap (rad/s, like the record), the acceleration (orbs/s^2), the furthest the drag target may lead the bike (orbs) */ maxYawRate: 0.38, accel: 1.9, maxLead: 1.6,
  /** an orb is picked up when the bike passes within this (orbs); it re-arms once the bike is this far away */ pick: 0.16, rearm: 0.45,
  /** the porch: the bike starts / leaves at the door at this index (< 0); the entry ride is faster by this factor */ doorS: -1.25, introSpeed: 2.2,
  /** a jump to a plaque: duration = clamp(0.45 + 0.07 * orbs, 0.45, 1.5) s; a longer one than this many orbs fades through the veil */ jumpMin: 0.45, jumpMax: 1.5, veilFrom: 8,
  /** a date plaque every this many orbs */ markEvery: 6,
  /** only orbs within [s - below, s + above] are drawn */ below: 6, above: 15,
  /** orb diameter, its centre above the lane, the radial offset (alternating sides so the bike rides BETWEEN them), the draw scale of pedestal + mark */ orbD: 1.8, orbY: 1.2, orbSide: 1.25,
} as const;
export const TURN = Math.PI * 2 / IN.perTurn;
/** the fastest ride: the heading rate cap in orbs/s (heading rate = TURN * orbs/s) */
export const VMAX = IN.maxYawRate / TURN;
/** newest first (the bottom of the helix is the newest) */
export const ordered = (v: readonly OwnVoice[]): OwnVoice[] => [...v].sort((a, b) => b.postedAt - a.postedAt || (a.id < b.id ? -1 : 1));
export const angleAt = (i: number) => IN.a0 + i * TURN;
export const heightAt = (i: number) => (i * IN.dyTurn) / IN.perTurn;
/** a point on the lane at index i, `r` away from the axle */
export const lanePoint = (i: number, r: number = IN.laneR) => { const a = angleAt(i); return { x: Math.cos(a) * r, y: heightAt(i), z: Math.sin(a) * r }; };
/** the side an orb stands on: always the INNER side (toward the axle), so the bike's centre line and the chase camera's outer side stay clear */
export const sideOf = (_i: number) => -1;
export const orbBase = (i: number) => lanePoint(i, IN.laneR + sideOf(i) * IN.orbSide);
export const orbCentre = (i: number) => { const p = orbBase(i); return { x: p.x, y: p.y + IN.orbY, z: p.z }; };
export const roomHeight = (n: number) => heightAt(Math.max(n, 4)) + 9;
/** the bike's pose at ride position s: on the lane's centre line, heading along it (rotation.y = -angle for a +z-facing model), pitched with the slope */
export const bikePose = (s: number) => { const p = lanePoint(s), a = angleAt(s); return { x: p.x, y: p.y, z: p.z, heading: -a, pitch: -Math.atan2(IN.dyTurn / IN.perTurn, IN.laneR * TURN) }; };
/** the chase camera: behind the bike on the lane's outside, above it, looking ahead along the lane; `thc` = the smoothed (lagging) lane angle of the bike, `y` its height */
export function cameraFor(s: number, thc: number = angleAt(s)): { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number } } {
  const y = heightAt(s), R = IN.laneR, slope = IN.dyTurn / (2 * Math.PI * R); // height per unit of lane length
  const rx = Math.cos(thc), rz = Math.sin(thc), tx = -rz, tz = rx; // radial and tangent (the direction of travel) at the lagging angle
  return {
    pos: { x: rx * (R + IN.camOut) - tx * IN.camBack, y: y - IN.camBack * slope + IN.camUp, z: rz * (R + IN.camOut) - tz * IN.camBack },
    look: { x: rx * (R - IN.lookIn) + tx * IN.lookAhead, y: y + IN.lookAhead * slope + IN.lookUp, z: rz * (R - IN.lookIn) + tz * IN.lookAhead },
  };
}
/** the lagging camera angle: follows `th` with a first-order lag (instant when reduced) */
export const stepCamAngle = (thc: number, th: number, dt: number, reduced = false) => (reduced ? th : thc + (th - thc) * (1 - Math.exp(-IN.yawLag * dt)));
export const maxS = (n: number) => Math.max(0, n - 1) + 1.2; /* a little porch past the newest end: the top */
export const minS = IN.doorS;
export const clampS = (s: number, n: number) => Math.max(minS, Math.min(maxS(n), s));
export const visibleRange = (s: number, n: number): [number, number] => [Math.max(0, Math.floor(s - IN.below)), Math.min(n - 1, Math.ceil(s + IN.above))];

export type Jump = { s0: number; s1: number; t: number; dur: number };
export type Ride = { s: number; v: number; target: number; jump: Jump | null; intro: boolean; inside: Set<number>; exitAsked: boolean };
export const createRide = (): Ride => ({ s: IN.doorS, v: 0, target: 0, jump: null, intro: true, inside: new Set(), exitAsked: false });
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** a drag of `dyPx` (finger UP = negative dy = ride forward/up): moves the target, which may lead the bike by at most maxLead orbs; ignored during the entry ride and a jump */
export function dragRide(r: Ride, dyPx: number, n: number): Ride {
  if (r.jump || r.intro) return r; r.target = clampS(Math.max(r.s - IN.maxLead, Math.min(r.s + IN.maxLead, r.target - dyPx / IN.pxPerOrb)), n); return r;
}
/** the finger lifted: stop where the current speed would carry the bike with the ordinary deceleration (an eased stop, no bounce) */
export function releaseRide(r: Ride, n: number): Ride { if (r.jump || r.intro) return r; r.target = clampS(r.s + Math.sign(r.v) * (r.v * r.v) / (2 * IN.accel), n); return r; }
export function planJump(s0: number, s1: number): Jump { const d = Math.abs(s1 - s0); return { s0, s1, t: 0, dur: Math.max(IN.jumpMin, Math.min(IN.jumpMax, IN.jumpMin + 0.07 * d)) }; }
/** start a jump (eased ride, <= 1.5 s) to index i (a plaque or an orb); false when it is already there */
export function jumpTo(r: Ride, i: number, n: number): boolean { const s1 = clampS(i, n); if (Math.abs(s1 - r.s) < 0.05 || r.intro) return false; r.jump = planJump(r.s, s1); r.inside.clear(); r.v = 0; r.target = s1; return true; }
/** 0..1 cream veil over a long jump (a fade instead of a dizzy spin) */
export const jumpVeil = (j: Jump | null) => (!j || Math.abs(j.s1 - j.s0) <= IN.veilFrom ? 0 : 0.9 * Math.sin(Math.PI * Math.min(1, j.t / j.dur)) ** 2);
/** advance the ride one step; returns the previous s (for the pick-up sweep). Reduced motion: 1:1 with the drag (no easing, no speed ramp). */
export function stepRide(r: Ride, dt: number, n: number, reduced = false): number {
  const prev = r.s;
  if (r.jump) { r.jump.t += dt; const k = reduced ? 1 : ease(r.jump.t / r.jump.dur); r.s = r.jump.s0 + (r.jump.s1 - r.jump.s0) * k; if (r.jump.t >= r.jump.dur || reduced) { r.s = r.jump.s1; r.jump = null; r.v = 0; } return prev; }
  if (reduced) { r.s = r.intro ? Math.min(r.target, r.s + VMAX * 2 * dt) : r.target; r.v = 0; if (r.intro && r.s >= 0) r.intro = false; return prev; }
  const vmax = VMAX * (r.intro ? IN.introSpeed : 1), e = r.target - r.s, want = Math.sign(e) * Math.min(vmax, Math.sqrt(2 * IN.accel * Math.abs(e)));
  const a = IN.accel * (r.intro ? 1.6 : 1) * dt; r.v += Math.max(-a, Math.min(a, want - r.v)); r.s += r.v * dt;
  if ((e > 0 && r.s >= r.target) || (e < 0 && r.s <= r.target)) { r.s = r.target; r.v = 0; }
  r.s = clampS(r.s, n); if (r.intro && r.s >= 0) r.intro = false; return prev;
}
/** the bike left through the door: rode back to the porch with the target there too (once the entry ride is over) */
export function wantsExit(r: Ride): boolean { if (r.intro || r.jump || r.exitAsked) return false; if (r.s <= IN.doorS + 0.04 && r.target <= IN.doorS + 0.04) { r.exitAsked = true; return true; } return false; }
/** pick-up: the orbs the bike passed through/near on the way prev -> s (a swept test) that it had not just picked; the nearest to s first. `inside` keeps an orb "touched" until the bike is rearm away (so passing again re-plays only after leaving). */
export function pickScan(r: Ride, prev: number, n: number): number[] {
  for (const i of [...r.inside]) if (Math.abs(r.s - i) > IN.rearm) r.inside.delete(i);
  if (r.jump) return []; const lo = Math.min(prev, r.s), hi = Math.max(prev, r.s), out: number[] = [];
  for (let i = Math.max(0, Math.floor(lo - IN.pick)); i <= Math.min(n - 1, Math.ceil(hi + IN.pick)); i++) { const d = i < lo ? lo - i : i > hi ? i - hi : 0; if (d < IN.pick && !r.inside.has(i)) { r.inside.add(i); out.push(i); } }
  return out.sort((a, b) => Math.abs(a - r.s) - Math.abs(b - r.s));
}
/** the date plaques: every IN.markEvery-th orb carries its post's month/day (Japan time, no year, no counts, no ranks) */
export const dateLabel = (postedAt: number): string => { const d = new Date(postedAt + 9 * 3600e3); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; };
export const markers = (voices: readonly OwnVoice[]): { index: number; label: string }[] => { const out: { index: number; label: string }[] = []; for (let i = 0; i < voices.length; i += IN.markEvery) out.push({ index: i, label: dateLabel(voices[i].postedAt) }); return out; };
/** the fast-travel rail: at most `max` plaques spread evenly over the whole list (first and last included) */
export function railMarkers<T extends { index: number }>(m: readonly T[], max = 7): T[] { if (m.length <= max) return [...m]; const out: T[] = []; for (let k = 0; k < max; k++) out.push(m[Math.round((k * (m.length - 1)) / (max - 1))]); return out; }
/** the screen-nearest orb to a tap (centres projected by the caller): index or -1 */
export function nearestOrb(screen: { i: number; x: number; y: number }[], px: number, py: number, radius = 46): number { let best = -1, bd = radius * radius; for (const o of screen) { const d = (o.x - px) ** 2 + (o.y - py) ** 2; if (d < bd) { bd = d; best = o.i; } } return best; }
