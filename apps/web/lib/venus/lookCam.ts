import { LOOK } from './config';

/**
 * The lying camera (first person, looking up at the sky; VENUS-DESIGN-V2 section 5). Drag turns the view; it never turns faster than LOOK.rateMax (90 deg/s), eases (critically damped),
 * keeps yaw within +-70 deg of the body and pitch within 15..75 deg. No inertia, no head-bob. Pure.
 */
export type LookCam = { yaw: number; pitch: number; tYaw: number; tPitch: number; vYaw: number; vPitch: number };
export const createLook = (): LookCam => ({ yaw: 0, pitch: LOOK.pitchRest, tYaw: 0, tPitch: LOOK.pitchRest, vYaw: 0, vPitch: 0 });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** a drag of (dx, dy) CSS px: dragging right turns the view right, dragging down looks higher (like pulling the sky down) */
export function dragLook(l: LookCam, dx: number, dy: number, px = 260): void {
  l.tYaw = clamp(l.tYaw + (dx / px) * LOOK.yawMax * 1.4, -LOOK.yawMax, LOOK.yawMax);
  l.tPitch = clamp(l.tPitch + (dy / px) * (LOOK.pitchMax - LOOK.pitchMin), LOOK.pitchMin, LOOK.pitchMax);
}
export function resetLook(l: LookCam): void { l.tYaw = 0; l.tPitch = LOOK.pitchRest; }
export function stepLook(l: LookCam, dt: number, reduced = false): void {
  const follow = (cur: number, target: number) => {
    if (reduced) return target;
    const k = 1 - Math.exp(-dt / 0.18);
    const want = (target - cur) * k;
    const cap = LOOK.rateMax * dt;
    return cur + clamp(want, -cap, cap);
  };
  const y0 = l.yaw, p0 = l.pitch; l.yaw = follow(l.yaw, l.tYaw); l.pitch = follow(l.pitch, l.tPitch);
  l.vYaw = (l.yaw - y0) / Math.max(dt, 1e-6); l.vPitch = (l.pitch - p0) / Math.max(dt, 1e-6);
}
/** the world look direction for a body that lies with its head toward `bodyYaw` (the way past the head, away from the booth) */
export function lookDir(l: LookCam, bodyYaw: number): { x: number; y: number; z: number } {
  const yaw = bodyYaw + l.yaw; const c = Math.cos(l.pitch);
  return { x: Math.sin(yaw) * c, y: Math.sin(l.pitch), z: Math.cos(yaw) * c };
}
