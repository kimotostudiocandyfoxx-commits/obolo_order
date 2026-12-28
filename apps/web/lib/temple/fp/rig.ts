import { settle, type Area } from '../hall';

/**
 * The first-person rig of the start flow (design/spec/moon-core/TEMPLE-START.md): an eye-height camera that walks the same areas as the overhead hero (the Area's bounds and solids slide it),
 * with a left-thumb stick (move), a right-side drag (look, with limits), tap-to-walk waypoints and a "gentle" setting: low speed, smooth acceleration, a very small head bob (none with reduced motion).
 * Pure maths, no three.js: the camera pose is `pose()` (position, look direction, vertical fov) and the host (TempleStart) feeds it to the world's `camBlend`.
 * Convention as lib/temple/hall.ts: yaw 0 = facing north (-z), + = turning east; the forward vector is (sin yaw, -cos yaw).
 */
export type FpCfg = {
  /** eye height (avatar heights = world units; the overhead hero is ~1.26 tall) */
  eye: number;
  /** vertical fov (deg) in portrait / landscape */
  fovPortrait: number; fovLandscape: number;
  /** walking speed (world units / s) at full stick, strafe factor, how fast the speed eases */
  speed: number; strafe: number; ease: number;
  /** the walker's radius against walls and columns (smaller than the overhead hero's: the eye is close to the wall) */
  radius: number;
  /** look: pitch limits (rad), the fastest turning rate (rad / s) of a drag or of a waypoint turn, and the smoothing of the look */
  pitchMin: number; pitchMax: number; turnRate: number; lookSmooth: number;
  /** head bob (world units, rad per unit walked); 0 with reduced motion */
  bobAmp: number; bobFreq: number;
};
export const FP_CFG: FpCfg = { eye: 1.12, fovPortrait: 78, fovLandscape: 52, speed: 1.9, strafe: 0.6, ease: 7, radius: 0.22, pitchMin: -0.5, pitchMax: 0.42, turnRate: 1.7, lookSmooth: 14, bobAmp: 0.014, bobFreq: 6.5 };
/** the horizontal view limit of a segment: yaw within `range` of `centre` (rad); null = free */
export type YawLimit = { centre: number; range: number } | null;
export type FpState = { x: number; z: number; vx: number; vz: number; yaw: number; pitch: number; /** the yaw the look is easing to */ yawT: number; pitchT: number; walked: number; t: number };
export type FpInput = {
  /** stick: x right +, y forward + (each -1..1) */
  moveX: number; moveY: number;
  /** look delta this frame (rad): drag right = + yaw, drag down = + pitch (looking down) */
  lookYaw: number; lookPitch: number;
};
export const NO_INPUT: FpInput = { moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0 };
export const newFp = (x: number, z: number, yaw = 0): FpState => ({ x, z, vx: 0, vz: 0, yaw, pitch: 0, yawT: yaw, pitchT: 0, walked: 0, t: 0 });

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const wrapPi = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const easeK = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));
/** clamp a yaw into the segment's limit (shortest way round) */
export const limitYaw = (yaw: number, lim: YawLimit): number => (lim ? lim.centre + clamp(wrapPi(yaw - lim.centre), -lim.range, lim.range) : yaw);

/** a waypoint walk ("tap to walk" / auto-approach): the input that walks the rig toward `goal` (turn first when far off, then go); `arrived` within `r` */
export type Goal = { x: number; z: number; /** stop this close */ r: number };
export function goalInput(st: Pick<FpState, 'x' | 'z' | 'yaw'>, g: Goal): { input: FpInput; dist: number; arrived: boolean; wantYaw: number } {
  const dx = g.x - st.x, dz = g.z - st.z, dist = Math.hypot(dx, dz);
  const wantYaw = Math.atan2(dx, -dz);
  const off = wrapPi(wantYaw - st.yaw);
  if (dist <= g.r) return { input: NO_INPUT, dist, arrived: true, wantYaw };
  // go forward only once roughly facing the goal (no sliding sideways): full speed inside 0.5 rad, none beyond 1.1 rad
  const fwd = clamp(1.6 - Math.abs(off) / 0.6, 0, 1);
  return { input: { moveX: 0, moveY: fwd, lookYaw: 0, lookPitch: 0 }, dist, arrived: false, wantYaw };
}

/**
 * One frame. `area` supplies bounds / solids (pass an Area whose bounds are the first-person walking rectangle); `lim` limits the view; `goal` (optional) steers by itself while the stick is idle.
 * Returns the state (mutated in place).
 */
export function stepFp(area: Area, st: FpState, inp: FpInput, dt: number, o: { cfg?: FpCfg; lim?: YawLimit; goal?: Goal | null; frozen?: boolean } = {}): FpState {
  const cfg = o.cfg ?? FP_CFG;
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  if (o.frozen) { st.vx = st.vz = 0; return st; }
  let mx = clamp(inp.moveX, -1, 1), my = clamp(inp.moveY, -1, 1), lyaw = inp.lookYaw;
  const stick = Math.hypot(mx, my) > 0.05;
  if (!stick && o.goal) {
    const g = goalInput(st, o.goal);
    my = g.input.moveY;
    // turn toward the goal at the gentle turning rate
    lyaw = clamp(wrapPi(g.wantYaw - st.yawT), -cfg.turnRate * dt, cfg.turnRate * dt);
  }
  // look: the drag moves the target yaw / pitch, the view eases to it (smooth, never a jump); the segment's limit is applied to the target
  st.yawT = limitYaw(st.yawT + lyaw, o.lim ?? null);
  st.pitchT = clamp(st.pitchT + inp.lookPitch, cfg.pitchMin, cfg.pitchMax);
  const k = easeK(cfg.lookSmooth, dt);
  st.yaw += wrapPi(st.yawT - st.yaw) * k;
  st.pitch += (st.pitchT - st.pitch) * k;
  // move: relative to the view's yaw; a stick pushed back walks backwards slowly, a sideways push strafes slowly (no running: the speed is capped)
  const mag = Math.min(1, Math.hypot(mx, my));
  const fwd = my >= 0 ? my : my * 0.5, side = mx * cfg.strafe;
  const sy = Math.sin(st.yaw), cy = Math.cos(st.yaw);
  const tx = (sy * fwd + cy * side) * cfg.speed, tz = (-cy * fwd + sy * side) * cfg.speed;
  const e = easeK(mag > 0 ? cfg.ease : cfg.ease * 0.8, dt);
  st.vx += (tx - st.vx) * e; st.vz += (tz - st.vz) * e;
  const len = Math.hypot(st.vx, st.vz) * dt;
  const n = Math.max(1, Math.ceil(len / 0.1));
  for (let i = 0; i < n; i++) {
    const nx = st.x + (st.vx * dt) / n, nz = st.z + (st.vz * dt) / n;
    const p = settle(area, nx, nz, cfg.radius);
    if (Math.abs(p.x - nx) > 1e-6) st.vx *= 0.6;
    if (Math.abs(p.z - nz) > 1e-6) st.vz *= 0.6;
    st.walked += Math.hypot(p.x - st.x, p.z - st.z);
    st.x = p.x; st.z = p.z;
  }
  return st;
}

/** the camera pose: eye position (with the small bob), the point it looks at, the vertical fov; `reduced` = no bob */
export function pose(st: FpState, aspect: number, o: { cfg?: FpCfg; reduced?: boolean } = {}): { pos: [number, number, number]; look: [number, number, number]; fov: number } {
  const cfg = o.cfg ?? FP_CFG;
  const bob = o.reduced ? 0 : Math.sin(st.walked * cfg.bobFreq) * cfg.bobAmp * Math.min(1, Math.hypot(st.vx, st.vz) / cfg.speed);
  const y = cfg.eye + bob;
  const cp = Math.cos(st.pitch);
  const dx = Math.sin(st.yaw) * cp, dy = -Math.sin(st.pitch), dz = -Math.cos(st.yaw) * cp;
  return { pos: [st.x, y, st.z], look: [st.x + dx * 4, y + dy * 4, st.z + dz * 4], fov: aspect < 0.9 ? cfg.fovPortrait : cfg.fovLandscape };
}
/** "tap to walk": the ground point under a tap at normalised screen (nx, ny in -1..1, y up) for an eye at `eye` height looking along `yaw` / `pitch` with vertical `fov` (deg) and `aspect`; null when the tap is above the horizon (no ground there) */
export function groundPoint(st: Pick<FpState, 'x' | 'z' | 'yaw' | 'pitch'>, nx: number, ny: number, fov: number, aspect: number, eye = FP_CFG.eye): { x: number; z: number } | null {
  const th = Math.tan((fov * Math.PI) / 360);
  // ray in camera space (x right, y up, -z forward), then pitch and yaw
  let rx = nx * th * aspect, ry = ny * th, rz = -1;
  const cp = Math.cos(-st.pitch), sp = Math.sin(-st.pitch); // pitch is + = looking down
  const ry2 = ry * cp - rz * sp, rz2 = ry * sp + rz * cp; ry = ry2; rz = rz2;
  if (ry >= -0.02) return null;
  const t = eye / -ry;
  const lx = rx * t, lz = rz * t; // local ground offset (x right, z forward = negative)
  const sy = Math.sin(st.yaw), cy = Math.cos(st.yaw);
  return { x: st.x + lx * cy - lz * sy, z: st.z + lx * sy + lz * cy };
}
