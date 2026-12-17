/**
 * Camera follow, adapted from r3f-zig-zag's `useCameraFollow` (src/js/hook/useCameraFollow.ts, commit 4d18d72f).
 * Original © 2025 Cristian Marcelo de Picciotto (https://d3p1.dev/), MIT licence — see ./LICENSE-r3f-zig-zag.txt.
 *
 * Changes for OBOLO's trips: no physics body (it follows any point), frame-rate independent exponential damping instead
 * of `lerp(factor * delta)` (which overshoots on long frames), and a separate look-ahead so the camera always looks
 * forward INTO the screen with a gentle lean toward where you steer (motion-sickness care: no roll, small offsets).
 */
import * as THREE from 'three';

export type FollowCfg = {
  /** how far behind the heading, and how high above the followed point, the camera sits */
  back: number;
  up: number;
  /** where the camera looks: this far ahead along the camera's heading and this far above the point */
  lookAhead: number;
  lookUp: number;
  /** how fast the camera swings round to your heading (1/s) — lower = a lazier, calmer swing */
  yawRate: number;
  /** how fast it catches up in position */
  posRate: number;
  lookRate: number;
  /** how much of the target's height change the camera copies (1 = all; <1 keeps the horizon calmer) */
  vertFollow: number;
};

/** 1 − e^(−rate·dt): the share of the gap closed this frame, the same at 20 or 120 fps */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

/** shortest signed angle from a to b */
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * A chase camera for free flight: sits behind the heading, swinging round to it with a lag (so a turn is seen as the
 * world sweeping past, not a snap), no roll (motion-sickness care).
 */
export class CameraFollow {
  private look = new THREE.Vector3();
  private want = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private yaw = 0;
  private started = false;
  constructor(private cfg: FollowCfg) {}

  /** tilt the view: where the camera looks, above (+) or below (−) the followed point (a small planet's horizon is below you: look toward it) */
  setLookUp(v: number) {
    this.cfg = { ...this.cfg, lookUp: v };
  }

  /** how fast the camera swings round to your heading (the pivot of scheme c swings it faster) */
  setYawRate(v: number) {
    this.cfg = { ...this.cfg, yawRate: v };
  }

  /** the camera's own heading (lags yours) */
  get heading() {
    return this.yaw;
  }

  /**
   * The player is always at the local origin facing −z (the planet turns under them), so each frame the camera's own state must move
   * with the world: a world-fixed point p becomes R(−th)·(p − (tx, tz)) — the same `mv` the engine reports.
   */
  shift(camera: THREE.Camera, tx: number, tz: number, th: number): void {
    if (!this.started || (tx === 0 && tz === 0 && th === 0)) return;
    const c = Math.cos(th);
    const s = Math.sin(th);
    for (const v of [camera.position, this.look]) {
      const x = v.x - tx;
      const z = v.z - tz;
      v.x = x * c - z * s;
      v.z = x * s + z * c;
    }
    this.yaw -= th;
  }

  update(camera: THREE.Camera, target: THREE.Vector3, yaw: number, dt: number): void {
    const c = this.cfg;
    if (!this.started) this.yaw = yaw;
    else this.yaw += angleDelta(this.yaw, yaw) * damp(c.yawRate, dt);
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    // the damped share applies to the first 30 units of height only (above that — the canopy and the sky layer — the camera keeps its height relative to you, so you never slide out of frame)
    const ty = Math.min(target.y, 30);
    const hi = target.y - ty;
    this.want.set(target.x - fx * c.back, hi + ty * c.vertFollow + c.up, target.z - fz * c.back);
    this.lookAt.set(target.x + fx * c.lookAhead, hi + ty * (c.vertFollow + 1) * 0.5 + c.lookUp, target.z + fz * c.lookAhead);
    if (!this.started) {
      camera.position.copy(this.want);
      this.look.copy(this.lookAt);
      this.started = true;
    } else {
      camera.position.lerp(this.want, damp(c.posRate, dt));
      this.look.lerp(this.lookAt, damp(c.lookRate, dt));
    }
    camera.lookAt(this.look);
  }
}
