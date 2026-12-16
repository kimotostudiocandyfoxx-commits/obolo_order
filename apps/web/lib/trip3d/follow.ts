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
  /** camera position relative to the followed point */
  offset: [number, number, number];
  /** where the camera looks, relative to the followed point (negative z = ahead) */
  lookAhead: [number, number, number];
  /** how fast the camera catches up (1/s) — higher = stiffer */
  posRate: number;
  lookRate: number;
  /** how much of the target's sideways/vertical move the camera copies (1 = all; <1 keeps the horizon calmer) */
  sideFollow: number;
  vertFollow: number;
};

/** 1 − e^(−rate·dt): the share of the gap closed this frame, the same at 20 or 120 fps */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

export class CameraFollow {
  private look = new THREE.Vector3();
  private want = new THREE.Vector3();
  private started = false;
  constructor(private cfg: FollowCfg) {}

  update(camera: THREE.Camera, target: THREE.Vector3, dt: number): void {
    const c = this.cfg;
    this.want.set(target.x * c.sideFollow + c.offset[0], target.y * c.vertFollow + c.offset[1], target.z + c.offset[2]);
    const lookAt = new THREE.Vector3(target.x * (c.sideFollow + 1) * 0.5 + c.lookAhead[0], target.y * (c.vertFollow + 1) * 0.5 + c.lookAhead[1], target.z + c.lookAhead[2]);
    if (!this.started) {
      camera.position.copy(this.want);
      this.look.copy(lookAt);
      this.started = true;
    } else {
      camera.position.lerp(this.want, damp(c.posRate, dt));
      this.look.lerp(lookAt, damp(c.lookRate, dt));
    }
    camera.lookAt(this.look);
  }
}
