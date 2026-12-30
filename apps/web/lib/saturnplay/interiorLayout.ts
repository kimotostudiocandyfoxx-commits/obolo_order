// My Record's house INTERIOR (owner-approved concept saturnIN1, 2026-12-29): a tall round honey-wood room, a brass axle, ONE long helix lane winding up to the scalloped horn ceiling, the user's OWN past voices as pearl orbs on brass
// pedestals along it, newest at the bottom by the door. Pure layout + scroll maths (no three.js): the scene is components/saturn/interiorWorld.ts, the screen is HouseInterior.tsx.
import type { GenreId } from './config';

export type OwnVoice = { id: string; genre: GenreId; /** the voice's own text (always shown with it) */ text: string | null; durationSec: number; /** epoch ms */ postedAt: number; mediaUrl: string };

export const IN = {
  /** the lane's centre radius / width, the wall radius */ laneR: 5.6, laneW: 2.3, wallR: 10.5,
  /** orbs per full turn, the climb per turn */ perTurn: 7, dyTurn: 5.4,
  /** where the helix starts (angle of orb 0) */ a0: -1.15,
  /** the camera: radius, how far behind the focus along the lane (rad), height above the lane, how far ahead it looks (orbs) */ camR: 9.3, camBack: 0.85, camUp: 2.7, lookAhead: 1.1, lookUp: 0.5,
  /** drag: pixels per orb; momentum decay per second; fov */ pxPerOrb: 86, decay: 3.4, fov: 60,
  /** a date plaque every this many orbs */ markEvery: 6,
  /** only orbs within [f - below, f + above] are drawn */ below: 3, above: 9,
  /** orb diameter, its centre above the lane */ orbD: 1.5, orbY: 0.95,
} as const;
export const TURN = Math.PI * 2 / IN.perTurn;
/** newest first (the bottom of the helix is the newest) */
export const ordered = (v: readonly OwnVoice[]): OwnVoice[] => [...v].sort((a, b) => b.postedAt - a.postedAt || (a.id < b.id ? -1 : 1));
/** the lane angle at orb index i (may be fractional) */
export const angleAt = (i: number) => IN.a0 + i * TURN;
export const heightAt = (i: number) => (i * IN.dyTurn) / IN.perTurn;
/** a point on the lane centre line at index i, `r` away from the axle */
export const lanePoint = (i: number, r: number = IN.laneR) => { const a = angleAt(i); return { x: Math.cos(a) * r, y: heightAt(i), z: Math.sin(a) * r }; };
/** the orb's centre (on its pedestal) */
export const orbCentre = (i: number) => { const p = lanePoint(i); return { x: p.x, y: p.y + IN.orbY, z: p.z }; };
/** total room height for n orbs (the axle / wall / ceiling) */
export const roomHeight = (n: number) => heightAt(Math.max(n, 3)) + 7.5;
/** the camera for scroll position f (orbs from the bottom, continuous): outside the lane on the wall side, behind the focus along the lane, a little above, looking ahead along the lane and slightly up */
export function cameraFor(f: number, driftAngle = 0): { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number } } {
  const a = angleAt(f) - IN.camBack + driftAngle, y = heightAt(f) + IN.camUp; const L = lanePoint(f + IN.lookAhead, IN.laneR - 0.6);
  return { pos: { x: Math.cos(a) * IN.camR, y, z: Math.sin(a) * IN.camR }, look: { x: L.x, y: L.y + IN.lookUp, z: L.z } };
}
export const maxScroll = (n: number) => Math.max(0, n - 1);
export const clampScroll = (f: number, n: number) => Math.max(0, Math.min(maxScroll(n), f));
/** which orbs are drawn at scroll f (clamped to the list) */
export const visibleRange = (f: number, n: number): [number, number] => [Math.max(0, Math.floor(f - IN.below)), Math.min(n - 1, Math.ceil(f + IN.above))];

export type Scroll = { f: number; v: number };
export const createScroll = (): Scroll => ({ f: 0, v: 0 });
/** a drag of `dyPx` (finger moving UP = negative dy = travelling up the helix = older posts) */
export function dragScroll(s: Scroll, dyPx: number, n: number, dt: number): Scroll { const df = -dyPx / IN.pxPerOrb; s.f = clampScroll(s.f + df, n); s.v = dt > 0 ? df / dt : 0; if (s.f <= 0 || s.f >= maxScroll(n)) s.v = 0; return s; }
/** free scrolling after release: exponential decay (reduced motion: none), stops at the ends; no bounce, no shake */
export function stepScroll(s: Scroll, dt: number, n: number, reduced = false): Scroll {
  if (reduced) { s.v = 0; return s; }
  s.f = clampScroll(s.f + s.v * dt, n); s.v *= Math.exp(-IN.decay * dt); if (Math.abs(s.v) < 0.02) s.v = 0; if (s.f <= 0 || s.f >= maxScroll(n)) s.v = 0; return s;
}
/** go to an index with an eased step (used by keys / the lab / tests): returns the new f */
export const easeTo = (f: number, target: number, dt: number, n: number): number => clampScroll(f + (target - f) * (1 - Math.exp(-6 * dt)), n);

/** the date plaques: every IN.markEvery-th orb carries its post's month/day (Japan time, no year, no counts) */
export const dateLabel = (postedAt: number): string => { const d = new Date(postedAt + 9 * 3600e3); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; };
export const markers = (voices: readonly OwnVoice[]): { index: number; label: string }[] => { const out: { index: number; label: string }[] = []; for (let i = 0; i < voices.length; i += IN.markEvery) out.push({ index: i, label: dateLabel(voices[i].postedAt) }); return out; };
/** the screen-nearest orb to a tap, among the drawn ones (centres projected by the caller): index or -1 */
export function nearestOrb(screen: { i: number; x: number; y: number }[], px: number, py: number, radius = 46): number { let best = -1, bd = radius * radius; for (const o of screen) { const d = (o.x - px) ** 2 + (o.y - py) ** 2; if (d < bd) { bd = d; best = o.i; } } return best; }
