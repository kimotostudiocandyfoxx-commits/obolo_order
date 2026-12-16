/**
 * The walker on the closed town planet (pure, no three.js). The player never moves: the planet turns under the camera frame
 * (sphere.ts Frame = P up, T forward, B right). The walker has its own heading `rel` (rad, 0 = away from the camera, + = to the
 * right) that eases toward where the finger or the tapped door says; while it walks, the camera frame swings after it (the
 * heading eases back to 0), so the walker is seen from behind and the screen's "up" is always roughly where they go.
 *
 *  - hold-to-walk: `steer(az, power)` each frame the finger is down — az = direction relative to the camera frame (0 = up the
 *    screen), power 0..1 = how far the finger is (speed); letting go eases to a stop.
 *  - tap-to-walk: `goTo(dir)` walks to a planet point on its own; the speed is raised so the walk never takes longer than
 *    `MAX_AUTO_S` (a run, with the same easing in and out); `arrived()` is true when there.
 */
import { advanceFrame, angleBetween, dot, orthonormalize, turnFrame, type Frame, type V3 } from './sphere';
import { findPath } from './townNav';
import { headingToward, pushOut, type TownWorld } from './sphereTown';

export const WALK_MIN = 0.9;
export const WALK_MAX = 3.1;
export const RUN_MAX = 12;
export const MAX_AUTO_S = 8;

const wrapPi = (a: number) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

export class TownWalker {
  frame: Frame;
  /** heading relative to the camera frame (0 = away from the camera, + = right) */
  rel = 0;
  /** speed in world units/s (eased) */
  speed = 0;
  /** meters walked (stats) */
  walked = 0;
  private target: V3 | null = null;
  private autoSpeed = 0;
  private stuck = 0;
  private best = Infinity;
  private detour = 0;
  private path: V3[] = [];
  private input: { az: number; power: number } | null = null;

  constructor(
    private w: TownWorld,
    start: Frame = w.start,
  ) {
    this.frame = orthonormalize(start);
  }

  /** steer by hand this frame (az: direction in the camera frame; power 0..1) */
  steer(az: number, power: number) {
    this.target = null;
    this.input = { az, power };
  }
  /** let go: ease to a stop */
  release() {
    this.input = null;
  }
  goTo(dir: V3) {
    this.target = dir;
    this.input = null;
    this.best = Infinity;
    this.stuck = 0;
    this.detour = 0;
    this.path = findPath(this.w, this.frame.P, dir) ?? [dir];
    let dist = 0;
    let at = this.frame.P;
    for (const q of this.path) {
      dist += angleBetween(at, q) * this.w.R;
      at = q;
    }
    this.autoSpeed = Math.min(RUN_MAX, Math.max(2.2, dist / (MAX_AUTO_S * 0.85)));
  }
  cancelGoTo() {
    this.target = null;
    this.path = [];
  }
  get going(): boolean {
    return this.target != null;
  }
  /** the planet point being walked to, or null */
  get goal(): V3 | null {
    return this.target;
  }
  /** true when the auto-walk has reached its point (or can get no closer) — and clears it */
  arrived(range = 0.35): boolean {
    if (!this.target) return false;
    const d = angleBetween(this.target, this.frame.P) * this.w.R;
    if (d < range || (d < 1.6 && this.stuck > 0.45)) {
      this.target = null;
      return true;
    }
    return false;
  }
  /** teleport (the ink wipe has covered the screen) */
  place(f: Frame) {
    this.frame = orthonormalize(f);
    this.speed = 0;
    this.rel = 0;
    this.target = null;
    this.input = null;
  }

  step(dt: number) {
    let wantAz = this.rel;
    let wantSpeed = 0;
    let turnK = 7;
    if (this.target) {
      // the route's next point (the walker follows the path found round the shops; the last point is the door itself)
      while (this.path.length > 1 && angleBetween(this.path[0], this.frame.P) * this.w.R < 1.3) this.path.shift();
      const wp = this.path[0] ?? this.target;
      const h = headingToward(this.frame.P, wp);
      const az = Math.atan2(dot(h, this.frame.B), dot(h, this.frame.T));
      wantAz = az + this.detour;
      const d = angleBetween(this.target, this.frame.P) * this.w.R;
      // ease in (the first moments) and out (the last metres)
      const ease = Math.min(1, 0.25 + d / 3.0);
      wantSpeed = this.autoSpeed * ease;
      turnK = 9;
      if (d < this.best - 0.01) {
        this.best = d;
        this.stuck = 0;
      } else this.stuck += dt;
      this.detour = 0;
    } else if (this.input) {
      wantAz = this.input.az;
      const p = Math.min(1, Math.max(0, this.input.power));
      wantSpeed = WALK_MIN + (WALK_MAX - WALK_MIN) * p;
    }
    // the heading eases (shortest way round), the speed eases
    const da = wrapPi(wantAz - this.rel);
    if (wantSpeed > 0.05 || this.speed > 0.4) this.rel = wrapPi(this.rel + da * (1 - Math.exp(-dt * turnK)));
    this.speed += (wantSpeed - this.speed) * (1 - Math.exp(-dt * (wantSpeed > this.speed ? 6.5 : 5)));
    if (this.speed < 0.02 && wantSpeed === 0) this.speed = 0;
    if (this.speed > 0) {
      const arc = this.speed * dt;
      const nf = advanceFrame(this.frame, this.rel, arc / this.w.R);
      const P = pushOut(this.w, nf.P, arc);
      this.walked += angleBetween(P, this.frame.P) * this.w.R;
      this.frame = orthonormalize({ P, T: nf.T, B: nf.B });
      // the camera swings after the walker
      if (this.speed > 0.15) {
        const follow = Math.min(1.7, 0.55 + Math.abs(this.rel) * 1.1) * Math.min(1, this.speed / 1.4);
        const d = this.rel * (1 - Math.exp(-dt * follow));
        this.frame = turnFrame(this.frame, -d);
        this.rel -= d;
      }
    }
  }
}
