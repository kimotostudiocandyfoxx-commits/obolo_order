// SHOWTIME on Saturn as a RECORD PLAYER (owner 2026-12-30). Sitting at the sofa beside the tonearm: the arm (raised until now) swings out and LOWERS, the needle drops on the outer lane ring, the plate starts to turn slowly (showtime only), the
// voice orbs of the home feed ride the ring past the needle and the orb that touches the needle plays by itself (the plate eases to a crawl while it plays), the next orb arrives, the feed loops. Standing lifts the needle, the plate slows
// and stops. Pure maths (no three.js): the state machine, the ring of orb slots, the contact test, the arm pose.
import { ARM_YAW, NEEDLE, SEAT_PARK } from './config';
import type { Orb } from './types';

export const PLAYER = { omega: 0.34, ringN: 8, sitSecs: 1.0, armDown: 1.4, armUp: 1.1, spinUp: 1.6, spinDown: 1.8, crawl: 0.1, contact: 0.05, orbFade: 0.6, doneFade: 0.5, reducedFade: 0.7, firstGap: 0.5, armLift: 0.42, armSwing: 0.24 } as const;
export type PlayerPhase = 'off' | 'sit' | 'down' | 'run' | 'lift' | 'slow';
export type Slot = { angle: number; orb: Orb | null; state: 'empty' | 'idle' | 'playing' | 'done'; /** 0..1 appear / fade opacity */ alpha: number; t: number };
export type Player = { phase: PlayerPhase; t: number; /** 0 raised .. 1 lowered */ arm: number; omega: number; /** the plate's rotation (rad, increasing = orbs travel toward the needle) */ phi: number; slots: Slot[]; playing: number | null; played: number; reduced: boolean; pending: Orb[]; assigned: number; calm: boolean };
const TAU = Math.PI * 2, wrap = (a: number) => { a %= TAU; return a < 0 ? a + TAU : a; }, wrapPi = (a: number) => { a = wrap(a); return a > Math.PI ? a - TAU : a; };
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export function createPlayer(reduced = false): Player {
  const d = TAU / PLAYER.ringN; const slots: Slot[] = Array.from({ length: PLAYER.ringN }, (_, k) => ({ angle: wrap(NEEDLE.angle - (PLAYER.firstGap + k * d)), orb: null, state: 'empty' as const, alpha: 0, t: 0 }));
  return { phase: 'off', t: 0, arm: 0, omega: 0, phi: 0, slots, playing: null, played: 0, reduced, pending: [], assigned: 0, calm: false };
}
/** the slot's angle in the world (the plate has turned by phi) */
export const slotWorldAngle = (p: Player, k: number) => wrap(p.slots[k].angle + p.phi);
export const sitPlayer = (p: Player) => { if (p.phase === 'off' || p.phase === 'lift' || p.phase === 'slow') { p.phase = 'sit'; p.t = 0; } };
export const standPlayer = (p: Player) => { if (p.phase === 'sit' || p.phase === 'down' || p.phase === 'run') { p.phase = 'lift'; p.t = 0; p.playing = null; for (const s of p.slots) if (s.state === 'playing') s.state = 'idle'; } };
/** the orbs waiting to ride the ring (the feed's next orbs, in order) */
export const feedPlayer = (p: Player, orbs: readonly Orb[]) => { p.pending.push(...orbs); };
export const needsFeed = (p: Player) => p.phase !== 'off' && p.pending.length < 4;
/** nothing to play at all (the feed was empty): a calm line, the plate turns quietly */
export const setCalm = (p: Player, calm: boolean) => { p.calm = calm; };
export type PlayerEvent = { contact?: number; ended?: number; stopped?: boolean };
/** is the arm down enough to read the record (the needle touching)? */
export const needleDown = (p: Player) => p.arm > 0.98;
/** the arm pose for a lowering fraction a (0 raised .. 1 down): yaw about the pivot and the pitch that lifts the head; eased (a soft settle, no bounce) */
export function armPose(a: number): { yaw: number; pitch: number } { const e = ease(a); return { yaw: ARM_YAW + PLAYER.armSwing * (1 - e), pitch: -PLAYER.armLift * (1 - e) }; }
function assign(p: Player, k: number) { const s = p.slots[k], o = p.pending.shift(); if (!o) return false; s.orb = o; s.state = 'idle'; s.alpha = 0; s.t = 0; p.assigned++; return true; }
/** advance the player: the arm, the plate, the ring (refilling slots that have come round to the far side), the contact test */
export function stepPlayer(p: Player, dt: number): PlayerEvent {
  const ev: PlayerEvent = {}; if (p.phase === 'off') return ev; p.t += dt;
  const downT = p.reduced ? 0.05 : PLAYER.armDown, upT = p.reduced ? 0.05 : PLAYER.armUp;
  if (p.phase === 'sit') { if (p.t >= (p.reduced ? 0.05 : PLAYER.sitSecs)) { p.phase = 'down'; p.t = 0; } }
  else if (p.phase === 'down') { p.arm = Math.min(1, p.t / downT); if (p.arm >= 1) { p.phase = 'run'; p.t = 0; if (!p.reduced) for (let k = 0; k < p.slots.length; k++) if (p.slots[k].state === 'empty') assign(p, k); /* the ring starts full: the first orbs ride in order toward the needle */ } }
  else if (p.phase === 'lift') { p.arm = Math.max(0, 1 - p.t / upT); if (p.arm <= 0) { p.phase = 'slow'; p.t = 0; } }
  const running = p.phase === 'run';
  // the plate: eases up while running, crawls while an orb plays, eases down after standing (none at all in reduced motion)
  if (!p.reduced) { const target = running ? (p.playing !== null ? PLAYER.omega * PLAYER.crawl : PLAYER.omega) : p.phase === 'slow' || p.phase === 'lift' ? 0 : 0; const rate = running ? PLAYER.omega / PLAYER.spinUp : PLAYER.omega / PLAYER.spinDown; p.omega += Math.max(-rate * dt * (p.playing !== null ? 2.5 : 1), Math.min(rate * dt, target - p.omega)); p.phi = wrap(p.phi + p.omega * dt); }
  if (p.phase === 'slow' && (p.omega < 1e-3 || p.reduced)) { p.omega = 0; p.phase = 'off'; p.t = 0; ev.stopped = true; for (const s of p.slots) { s.orb = null; s.state = 'empty'; s.alpha = 0; } p.pending.length = 0; p.playing = null; }
  // the ring
  for (let k = 0; k < p.slots.length; k++) {
    const s = p.slots[k]; s.t += dt;
    if (s.state === 'idle') s.alpha = Math.min(1, s.alpha + dt / (p.reduced ? PLAYER.reducedFade : PLAYER.orbFade));
    else if (s.state === 'done') { s.alpha = Math.max(0, s.alpha - dt / PLAYER.doneFade); if (s.alpha <= 0) { s.state = 'empty'; s.orb = null; } }
    // a free slot that has come round to the far side of the plate takes the next waiting orb (reduced motion: the plate does not turn, so a free slot at the needle takes it)
    if (s.state === 'empty' && (running || p.phase === 'run') && p.pending.length) { const dA = wrapPi(slotWorldAngle(p, k) - NEEDLE.angle); if (p.reduced ? p.playing === null && !p.slots.some((q) => q.state === 'idle') : Math.abs(dA) > Math.PI * 0.55) { if (p.reduced) s.angle = wrap(NEEDLE.angle - p.phi); assign(p, k); } }
  }
  // contact: an idle, fully formed orb whose slot is on the needle
  if (running && p.playing === null) for (let k = 0; k < p.slots.length; k++) { const s = p.slots[k]; if (s.state !== 'idle' || s.alpha < 0.95) continue; const dA = wrapPi(slotWorldAngle(p, k) - NEEDLE.angle); if (Math.abs(dA) <= PLAYER.contact || (p.reduced && s.alpha >= 1)) { s.state = 'playing'; s.t = 0; p.playing = k; p.played++; ev.contact = k; break; } }
  return ev;
}
/** the playing orb's voice has ended: the orb fades away, the plate resumes, the next one arrives */
export function endPlay(p: Player): number | null { const k = p.playing; if (k === null) return null; p.slots[k].state = 'done'; p.playing = null; return k; }
/** the orb's position on the plate (plate-local polar -> world, the plate centred at the origin): on the outer lane ring */
export const ringPoint = (angleWorld: number) => ({ x: Math.cos(angleWorld) * NEEDLE.r, z: Math.sin(angleWorld) * NEEDLE.r });
/** the slow cinematic camera: from behind and above the sofa, over the rider's shoulder at the needle and the ring; a very slow sway (none when reduced) */
export function showCamera(t: number, reduced: boolean): { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number }; fov: number } {
  // FIRST PERSON (owner 2026-12-30): the eyes of the seated rider, looking over the rim at the needle and the ring close by; only a tiny head-sway (none when reduced)
  const sx = reduced ? 0 : Math.sin(t * 0.37) * 0.035, sy = reduced ? 0 : Math.sin(t * 0.29 + 1) * 0.02, lx = reduced ? 0 : Math.sin(t * 0.23) * 0.12;
  return { pos: { x: SEAT_PARK.x + sx, y: EYE_Y + sy, z: SEAT_PARK.z + 0.1 }, look: { x: NEEDLE.x - 0.4 + lx, y: 0.9, z: NEEDLE.z + 0.9 }, fov: 64 };
}
/** the rider's eye height on the sofa / trike */
export const EYE_Y = 2.5;
export const SHOW_BLEND = { blendIn: 1.3, blendOut: 0.9 } as const;
export const blendStep = (w: number, on: boolean, dt: number, reduced: boolean) => (reduced ? (on ? 1 : 0) : Math.max(0, Math.min(1, w + (on ? dt / SHOW_BLEND.blendIn : -dt / SHOW_BLEND.blendOut))));
