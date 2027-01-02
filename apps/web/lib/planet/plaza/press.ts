import type { SteerInput } from '@/lib/input/parity';

/**
 * ONE FINGER on the plaza, as on Jupiter: hold = ride toward the finger, let go = stop, a short tap = a tap (it never makes you ride). Pure; the scene gives the finger, the hero's place on the screen and the time.
 *   tap    = under 260 ms and under 12 px of travel
 *   steer  = held over 140 ms, or travelled over 12 px; strongest 110 px away from the hero, none within 14 px
 * A second finger is ignored while one is down. A cancelled touch is never a tap.
 */
export const TAP_MS = 260, TAP_PX = 12, HOLD_MS = 140;
export const NO_STEER: SteerInput = { hold: false, dx: 0, dz: 0, amt: 0 };
export function steerToward(x: number, y: number, hero: { x: number; y: number }): SteerInput { const dx = x - hero.x, dy = y - hero.y, l = Math.hypot(dx, dy); return l < 14 ? { hold: true, dx: 0, dz: 0, amt: 0 } : { hold: true, dx: dx / l, dz: dy / l, amt: Math.min(1, l / 110) }; }
export type Press = {
  down(id: number, x: number, y: number, t: number): void; move(id: number, x: number, y: number): void;
  /** true = it was a tap */ up(id: number, x: number, y: number, t: number, cancelled?: boolean): boolean;
  /** ask every frame: where the finger steers now */ steer(t: number, hero: { x: number; y: number }): SteerInput;
  active(): boolean;
};
export function createPress(): Press {
  let d: { id: number; x: number; y: number; lx: number; ly: number; t: number; far: boolean } | null = null;
  return {
    down(id, x, y, t) { if (!d) d = { id, x, y, lx: x, ly: y, t, far: false }; },
    move(id, x, y) { if (!d || d.id !== id) return; d.lx = x; d.ly = y; if (Math.hypot(x - d.x, y - d.y) > TAP_PX) d.far = true; },
    up(id, x, y, t, cancelled = false) { if (!d || d.id !== id) return false; const p = d; d = null; return !cancelled && !p.far && t - p.t < TAP_MS && Math.hypot(x - p.x, y - p.y) < TAP_PX; },
    steer: (t, hero) => (d && (d.far || t - d.t > HOLD_MS) ? steerToward(d.lx, d.ly, hero) : NO_STEER), active: () => !!d,
  };
}
/** for a planet whose ride goes to a TARGET point: the point to ride to this frame (null = stop). `reach` = how far ahead, world units */
export const steerTarget = (me: { x: number; z: number }, s: SteerInput, reach = 8): { x: number; z: number } | null => (s.hold && s.amt > 0 ? { x: me.x + s.dx * reach * Math.max(0.35, s.amt), z: me.z + s.dz * reach * Math.max(0.35, s.amt) } : null);

/**
 * WHAT A TAP HITS: seat > thing > door > sky planet > nothing (Jupiter: MeadowCanvas pick). Among seats and things the one nearer the camera wins, so a thing in front of the sofa takes the tap. Boxes are CSS px: centre, width, height; z = depth (smaller = nearer).
 */
export type Box = { x: number; y: number; w: number; h: number; z: number };
export type Hit = { kind: 'seat' | 'thing' | 'door'; id: string } | { kind: 'sky' };
export const DOOR_HIT = { w: 52, h: 60 }, THING_HIT = 46;
const inside = (b: Box, x: number, y: number, minW: number, minH: number) => Math.abs(x - b.x) <= Math.max(b.w, minW) / 2 && Math.abs(y - b.y) <= Math.max(b.h, minH) / 2;
export function tapHit(s: { seats?: readonly (Box & { id: string })[]; things?: readonly (Box & { id: string })[]; doors?: readonly (Box & { id: string })[]; sky?: { x: number; y: number; d: number } | null }, x: number, y: number): Hit | null {
  const near = <T extends Box>(l: readonly T[] | undefined, ok: (b: T) => boolean) => (l ?? []).filter(ok).sort((a, b) => a.z - b.z)[0];
  const seat = near(s.seats, (b) => inside(b, x, y, 0, 0)), things = (s.things ?? []).map((b) => ({ b, d: Math.hypot(x - b.x, y - b.y) })).filter(({ b, d }) => d < Math.max(THING_HIT, Math.max(b.w, b.h) / 2 + 6)).sort((a, b) => a.d - b.d)[0]?.b;
  if (seat && (!things || seat.z <= things.z)) return { kind: 'seat', id: seat.id };
  if (things) return { kind: 'thing', id: things.id };
  const door = near(s.doors, (b) => inside(b, x, y, DOOR_HIT.w, DOOR_HIT.h)); if (door) return { kind: 'door', id: door.id };
  return s.sky && Math.hypot(x - s.sky.x, y - s.sky.y) < Math.max(28, s.sky.d / 2) ? { kind: 'sky' } : null;
}
