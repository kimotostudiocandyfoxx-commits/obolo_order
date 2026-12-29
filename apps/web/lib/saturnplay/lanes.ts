// Pure lane / angle helpers for the circular groove lanes (SATURN-DESIGN b8): 3 lanes u = -1 (left = outer ring), 0, +1 (right = inner ring) in the direction of travel (increasing theta).
import type { Plate } from './config';
export type Lane = -1 | 0 | 1;
export const clampLane = (u: number): Lane => (u < -0.5 ? -1 : u > 0.5 ? 1 : 0);
/** ring radius of a lane (left = outer) */
export const laneRadius = (p: Plate, u: number) => p.rMid - u * p.laneW;
export const TWO_PI = Math.PI * 2;
/** wrap to (-PI, PI] */
export const wrapPi = (a: number) => { a = (a + Math.PI) % TWO_PI; if (a < 0) a += TWO_PI; return a - Math.PI; };
/** wrap to [0, 2PI) */
export const wrap2Pi = (a: number) => { a %= TWO_PI; return a < 0 ? a + TWO_PI : a; };
/** world point of (theta, r) round a plate */
export const polar = (p: Plate, theta: number, r: number) => ({ x: p.cx + Math.cos(theta) * r, z: p.cz + Math.sin(theta) * r });
/** forward angle (yaw, forward = (sin h, cos h)) of a velocity */
export const headingOf = (vx: number, vz: number) => Math.atan2(vx, vz);
/** pointer input to a lane step (owner-approved controls): tap the left / right EDGE of the screen (outer 22 %, below the top strip) or the left / right third of the LOWER half; the middle stays */
export function tapLaneStep(x: number, y: number, w: number, h: number): -1 | 0 | 1 { if (y > h * 0.14 && x < w * 0.22) return -1; if (y > h * 0.14 && x > w * 0.78) return 1; if (y < h * 0.5) return 0; if (x < w / 3) return -1; if (x > (2 * w) / 3) return 1; return 0; }
/** an upward swipe anywhere = jump (mostly vertical, at least `min` px) */
export const swipeJump = (dx: number, dy: number, min = 40): boolean => dy < -min && Math.abs(dy) > Math.abs(dx) * 1.2;
/** a horizontal swipe to a lane step (anywhere): dx beyond `min` px */
export function swipeLaneStep(dx: number, dy: number, min = 28): -1 | 0 | 1 { if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.2) return 0; return dx < 0 ? -1 : 1; }
