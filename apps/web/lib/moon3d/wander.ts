import { walkSpeedJ } from './steer';

/**
 * Friends that WALK on the ground instead of hovering (owner 12/20; ?friends=moonWalk, off until the walking Moon body exists): each friend idles and walks slowly along its
 * small anchor circle (lib/moon3d/placement.ts: radius rad round the anchor), pauses now and then, faces its movement direction, and exposes {mode, speed, heading, phase}
 * for the shader-driven walk cycle of the new body (a speed / phase per instance). Pure state machine (tested). Speed = 0.3 of the hero's walking speed.
 */
export const WANDER = { speedFrac: 0.3, walkS: [4, 9], idleS: [1.5, 4], ease: 3 } as const;
export type WanderMode = 'idle' | 'walk';
export type Wander = {
  mode: WanderMode;
  /** ground speed now, units/s (eased) */
  speed: number;
  /** yaw (rad, 0 = +z) the figure faces */
  heading: number;
  /** angle on the anchor circle, rad */
  ang: number;
  /** +1 / -1: which way round the circle */
  dir: 1 | -1;
  /** seconds left in this mode */
  left: number;
  /** walk-cycle phase, 0..1 (advances with the distance walked) */
  phase: number;
};
const span = (r: () => number, [a, b]: readonly [number, number]) => a + (b - a) * r();
export function newWander(r: () => number, ang: number, dir: 1 | -1): Wander {
  return { mode: r() < 0.5 ? 'idle' : 'walk', speed: 0, heading: 0, ang, dir, left: span(r, WANDER.idleS), phase: r(), };
}
/** the walking speed (units/s) of a friend for a hero of height heroHJ (Jupiter units) */
export const wanderSpeedJ = (heroHJ: number) => WANDER.speedFrac * walkSpeedJ(heroHJ);
/** one step: dt s, the circle's radius rad (units), the target speed vmax; returns the position offset angle via w.ang. Heading follows the tangent while walking (eased) */
export function stepWander(w: Wander, dt: number, rad: number, vmax: number, r: () => number): Wander {
  w.left -= dt;
  if (w.left <= 0) {
    if (w.mode === 'walk') { w.mode = 'idle'; w.left = span(r, WANDER.idleS); }
    else { w.mode = 'walk'; w.left = span(r, WANDER.walkS); if (r() < 0.3) w.dir = (w.dir * -1) as 1 | -1; }
  }
  const target = w.mode === 'walk' ? vmax : 0;
  w.speed += (target - w.speed) * (1 - Math.exp(-WANDER.ease * dt));
  if (w.speed < 0.01 && target === 0) w.speed = 0;
  const omega = w.speed / Math.max(0.3, rad);
  w.ang += w.dir * omega * dt;
  w.phase = (w.phase + (w.speed * dt) / 1.6) % 1; // one cycle per 1.6 units walked
  if (w.speed > 0.05) {
    // the tangent of the circle: d/dang (cos a, sin a) * dir = (-sin a, cos a) * dir; yaw 0 = +z so yaw = atan2(dx, dz)
    const dx = -Math.sin(w.ang) * w.dir, dz = Math.cos(w.ang) * w.dir;
    let d = Math.atan2(dx, dz) - w.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    w.heading += d * Math.min(1, dt * 6);
  }
  return w;
}
/** where the friend is on its circle (anchor ax, az, radius rad) */
export const wanderPos = (w: Wander, ax: number, az: number, rad: number) => ({ x: ax + Math.cos(w.ang) * rad, z: az + Math.sin(w.ang) * rad });

/** the friend is held (the player is near, it is tapped, in a chat, or far in light mode): it eases to a stop and stays; the timers and the phase wait */
export function holdWander(w: Wander, dt: number): Wander {
  w.speed += (0 - w.speed) * (1 - Math.exp(-WANDER.ease * 2 * dt));
  if (w.speed < 0.01) w.speed = 0;
  return w;
}
