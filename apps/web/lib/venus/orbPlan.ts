import { LOOK, ORBS } from './config';
import type { RadioOrb } from './types';

/**
 * The radio orbs floating in the sky above the lying listener (VENUS-DESIGN-V2 section 3): up to ORBS.max visible, on three heights, slow bob, never overlapping.
 * Pure plan: positions are RELATIVE to the lying spot and its body yaw (the scene turns them into world positions). Playing rules (the Saturn D9 rule, question 1 of the design):
 * tap an orb = it drifts down in front of the listener and plays at once; tap it again = kept in Bluena; doing nothing = not kept; skip = it floats away.
 */
export type OrbState = 'idle' | 'coming' | 'playing' | 'ended' | 'leaving';
export type PlannedOrb = { orb: RadioOrb; slot: number; state: OrbState; t: number; kept: boolean };
export type OrbPlan = { orbs: PlannedOrb[]; queue: RadioOrb[]; time: number; playing: PlannedOrb | null; keptIds: string[]; log: string[]; max: number };
export const createOrbPlan = (max: number = ORBS.max): OrbPlan => ({ orbs: [], queue: [], time: 0, playing: null, keptIds: [], log: [], max: Math.max(1, Math.min(ORBS.max, max)) });
export const pushOrbs = (p: OrbPlan, more: RadioOrb[]): void => { const have = new Set([...p.orbs.map((o) => o.orb.workId), ...p.queue.map((o) => o.workId)]); for (const o of more) if (!have.has(o.workId)) { p.queue.push(o); have.add(o.workId); } };
/** how many more the feed should be asked for */
export const wantMore = (p: OrbPlan): number => Math.max(0, p.max + 3 - p.orbs.length - p.queue.length);

/** the rest position of slot i (0..8) relative to the listener: x right, y up, z ahead (the way the head points). 3 per height, spread by azimuth, the heights staggered so no two overlap */
export function slotPos(slot: number): { x: number; y: number; z: number } {
  const row = Math.floor(slot / 3) % 3, col = slot % 3;
  const az = ORBS.azimuth[col] + (row === 1 ? 0.0 : row === 0 ? -0.18 : 0.18);
  const d = ORBS.dist[row];
  return { x: Math.sin(az) * d, y: ORBS.heights[row], z: Math.cos(az) * d };
}
/** the slot of the orb's bob offset at time t (reduced motion: none) */
export function bob(slot: number, t: number, reduced: boolean): { x: number; y: number } {
  if (reduced) return { x: 0, y: 0 };
  return { x: Math.sin(t * 0.37 + slot * 1.7) * 0.5, y: Math.sin(t * 0.61 + slot * 2.3) * 0.7 };
}
/** the play position: in front of the face, a little above (the orb comes close) */
export const PLAY_POS = { x: 0, y: 5.2, z: 8.5 } as const;
const freeSlot = (p: OrbPlan): number => { const used = new Set(p.orbs.map((o) => o.slot)); for (let i = 0; i < p.max; i++) if (!used.has(i)) return i; return -1; };

/** advance: fills free slots from the queue, ages the orbs, ends a play after its duration (the orb then waits ~5 s, un-kept, and floats off) */
export function stepOrbPlan(p: OrbPlan, dt: number): { needMore: number } {
  p.time += dt;
  for (const o of p.orbs) {
    o.t += dt;
    if (o.state === 'coming' && o.t > 1.2) { o.state = 'playing'; o.t = 0; }
    else if (o.state === 'playing' && o.t >= o.orb.durationSec) { o.state = 'ended'; o.t = 0; if (p.playing === o) p.playing = null; }
    else if (o.state === 'ended' && o.t > 5) { o.state = 'leaving'; o.t = 0; }
  }
  p.orbs = p.orbs.filter((o) => !(o.state === 'leaving' && o.t > 2.2));
  while (p.queue.length) { const s = freeSlot(p); if (s < 0 || p.orbs.length >= p.max) break; p.orbs.push({ orb: p.queue.shift()!, slot: s, state: 'idle', t: 0, kept: false }); }
  return { needMore: wantMore(p) };
}
/** the listener taps an orb: idle -> it comes and plays (the one that played before leaves); the playing / ended one -> kept (second tap) */
export function tapOrb(p: OrbPlan, workId: string): 'picked' | 'kept' | 'none' {
  const o = p.orbs.find((x) => x.orb.workId === workId); if (!o) return 'none';
  if (o.state === 'idle') {
    if (p.playing) { p.playing.state = 'leaving'; p.playing.t = 0; p.log.push(`skipped:${p.playing.orb.workId}`); }
    o.state = 'coming'; o.t = 0; p.playing = o; p.log.push(`picked:${workId}`); return 'picked';
  }
  if ((o.state === 'coming' || o.state === 'playing' || o.state === 'ended') && !o.kept) { o.kept = true; p.keptIds.push(workId); p.log.push(`kept:${workId}`); return 'kept'; }
  return 'none';
}
/** stand up / leave the bowl: whatever plays is stopped (not kept unless it was) */
export function stopPlaying(p: OrbPlan): void { if (p.playing) { p.playing.state = 'leaving'; p.playing.t = 0; p.playing = null; } }
/** the orb nearest to a screen point (px) among the projected ones, within `radius` px; pure so it can be tested without three.js */
export function pickScreen(points: readonly { id: string; x: number; y: number; r: number }[], sx: number, sy: number, min = 34): string | null {
  let best: string | null = null, bs = 1;
  for (const p of points) { const s = Math.hypot(p.x - sx, p.y - sy) / Math.max(min, p.r); if (s < bs) { bs = s; best = p.id; } }
  return best;
}
export const lookRestElevation = (): number => LOOK.pitchRest;

/**
 * SHOWTIME on Venus (design: lying in the bowl IS the showtime): hands-free, the orbs play one after another, each for at most `cap` seconds (the Showtime chorus, 15 s), with a short gap; nothing is kept
 * (keeping stays an explicit tap). Pure: the scene calls `stepShowtime` every frame while the listener lies and the mode is on.
 */
export type Showtime = { on: boolean; wait: number; played: number };
export const SHOWTIME = { gap: 1.6, cap: 15 } as const;
export const createShowtime = (): Showtime => ({ on: false, wait: 0, played: 0 });
export function stepShowtime(p: OrbPlan, s: Showtime, dt: number): 'picked' | null {
  if (!s.on) { s.wait = 0; return null; }
  const pl = p.playing;
  if (pl && pl.state === 'playing' && pl.t >= Math.min(SHOWTIME.cap, pl.orb.durationSec)) { pl.state = 'ended'; pl.t = 0; p.playing = null; s.wait = 0; return null; }
  if (pl) { s.wait = 0; return null; }
  if (p.orbs.some((o) => o.state === 'coming')) return null;
  s.wait += dt; if (s.wait < SHOWTIME.gap) return null;
  const next = [...p.orbs].filter((o) => o.state === 'idle').sort((a, b) => a.slot - b.slot)[0]; if (!next) return null;
  s.wait = 0; s.played++; return tapOrb(p, next.orb.workId) === 'picked' ? 'picked' : null;
}
