// RIDING pose for the common 27-bone animal skeleton (ANIMAL-RIG.md, RIDER.md): an absolute seated pose + a gentle idle + a reaction to the mount's motion
// (the lab lerps it on top of the bind pose; no gait is solved). Pure maths (no GL), euler angles in the bone-local frame, 'YXZ' order as in gait.ts.
// Units: radians, model heights (1 = the figure). Axes (rest): +y up, +z forward, +x = the animal's LEFT.
import { Euler, Quaternion, Vector3 } from 'three';
import type { BoneName, RigDims, V3 } from '@/lib/animal3d-rig/skeleton';

export type RideMode = 'straddle' | 'side';
/** what the mount does, in the RIDER's frame (x = the rider's left, y = up, z = forward), heights / s and heights / s^2; flap = the mount's wing phase (cycles), 0 when not flapping */
export type RideMotion = { t: number; vel: V3; acc: V3; flap: number; speed01: number };
export type RideTune = {
  mode: RideMode;
  /** thigh swing forward (rad, 0 = hanging) and out to the side; knee bend (shank swings back under the thigh) */
  thigh: number; spread: number; knee: number; toe: number;
  /** lower the pelvis (heights, <= 0) */
  sink: number;
  /** arms: forward swing of the upper arm, the elbow flex, the hands' inward roll (grip) */
  arm: number; elbow: number; armIn: number; /** scale of the arm angles (the sheep clasps its hands: skin.extras.gait.armSwing); rider.ts sets it from the model */ armK: number;
  /** forward lean of the torso (rad) */
  lean: number;
  /** side seat only: pelvis yaw (rad, + = the knees go to the rider's left) */
  yaw: number;
  /** robe hem: how far the front panels ride up with the thighs (0..1) and how much the hem flutters */
  hemLift: number; flutter: number; /** scale of ALL hem-bone rotations (0 = the skirt stays rigid on the pelvis) */ hemK: number; /** scale of the tail swing (1 = as before): a streaming tail drags the skirt-back triangles of the wolf / koala */ tailK: number; /** seated drape (rad, NOT scaled by hemK): the back panels kick up / back so the skirt does not sink into the mount's back, and all four panels flare sideways over its flanks */ hemBackLift: number; hemFlare: number; /** seated drape of the FRONT panels over the thighs (rad, forward pitch, NOT scaled by hemK): the lap panels lie on the raised thighs so the thighs do not vanish into a hanging skirt */ hemDrape: number;
  /** feet planted on the mount's back: [x, z] of each ankle from the pelvis (model heights; +x = rider's left, +z forward), the knee pole direction (L / R), and the clearance of the ankle above the surface */
  footL: [number, number]; footR: [number, number]; poleL: V3; poleR: V3; ankleUp: number;
  /** extra pitch of the tail bones (rad, + = down; the Saturn trike lifts the fox's tails up behind the saddle like the concept) */ tailLift: number;
  /** draw the reins */ reins: boolean;
  /** feet: ankle height relative to the pelvis (model heights); null = planted on the mount's surface. footClamp: never below the surface (legs lying on the back) */ footDy: number | null; footClamp: boolean;
};
export const RIDE_DEFAULT: RideTune = { mode: 'straddle', thigh: 1.05, spread: 0.32, knee: 1.1, toe: 0.25, sink: 0, arm: 0.35, elbow: 0.35, armIn: 0.12, armK: 1, lean: 0.14, yaw: 0, hemLift: 0.9, flutter: 1, hemK: 0.2, tailK: 0.2, hemBackLift: 0, hemFlare: 0, hemDrape: 0, footL: [0.09, 0.26], footR: [-0.09, 0.26], poleL: [0.35, 0.6, 1], poleR: [-0.35, 0.6, 1], ankleUp: 0.0, tailLift: 0, reins: false, footDy: -0.03, footClamp: true };
/** Mercury: the lower body hangs inside the bowl (thighs a little forward, shanks down), hands rest on the rim */
export const BOWL_TUNE: Partial<RideTune> = { mode: 'straddle', footL: [0.07, 0.07], footR: [-0.07, 0.07], footDy: -0.12, footClamp: false, poleL: [0.1, 0.2, 1], poleR: [-0.1, 0.2, 1], arm: 0.45, elbow: 0.2, armIn: 0.05, lean: 0.06, hemLift: 0.2 };
/** Saturn trike: thighs forward and a little out, knees bent, the boots on the front flanks of the jelly body, hands forward to the handlebar (the lab tunes the numbers on the 8 animals) */
export const TRIKE_TUNE: Partial<RideTune> = { mode: 'straddle', thigh: 0.95, spread: 0.3, knee: 0.9, toe: 0.2, arm: 0.75, elbow: 0.3, armIn: 0.2, lean: 0.1, footL: [0.12, 0.3], footR: [-0.12, 0.3], poleL: [0.35, 0.6, 1], poleR: [-0.35, 0.6, 1], footDy: null, footClamp: false, hemLift: 0.8, tailLift: 1.0 };
export const RIDE_SIDE: Partial<RideTune> = { mode: 'side', yaw: -0.5, footL: [0.2, 0.27], footR: [0.1, 0.3], poleL: [0.7, 0.4, 0.6], poleR: [0.7, 0.4, 0.6] };
export type RidePose = { e: Partial<Record<BoneName, V3>>; hips: V3 };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const TAU = Math.PI * 2;
/** a critically-damped-ish follower used for the lag channels (rider.ts steps it each frame) */
export class Lag { x = 0; v = 0; constructor(public k = 90, public c = 14) {}
  step(target: number, dt: number) { const n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.k * (target - this.x) - this.c * this.v) * h; this.x += this.v * h; } return this.x; } }

/** the riding pose at time m.t. `lag` holds the smoothed channels of the mount's motion (see rider.ts): pitch (accel along z), roll (accel along x), bob (vertical accel) */
export function ridePose(tune: RideTune, m: RideMotion, lag: { pitch: number; roll: number; bob: number }): RidePose {
  const T = tune; const t = m.t; const e: Partial<Record<BoneName, V3>> = {}; const side = T.mode === 'side';
  const breath = Math.sin(t * TAU * 0.3);
  // hold on: the torso counter-leans against the mount's acceleration; the head lags (nod) and glances now and then
  const pitch = clamp(lag.pitch, -0.35, 0.35), roll = clamp(lag.roll, -0.3, 0.3), bob = clamp(lag.bob, -0.5, 0.5);
  e.hips = [-0.02 * bob, T.yaw, -roll * 0.35];
  e.spine = [-T.lean * 0.45 - 0.01 * breath + 0.5 * pitch, -T.yaw * 0.55, -roll * 0.35 + 0.01 * Math.sin(t * 0.8)];
  e.chest = [-T.lean * 0.55 + 0.012 * breath + 0.4 * pitch, -T.yaw * 0.45, -roll * 0.3];
  const glance = 0.1 * Math.sin(t * TAU * 0.09) + (Math.sin(t * TAU * 0.037) > 0.93 ? 0.25 : 0);
  e.neck = [T.lean * 0.5 - 0.35 * pitch + 0.03 * bob, 0.5 * glance + T.yaw * 0.2, 0.35 * roll];
  e.head = [T.lean * 0.4 - 0.3 * pitch + 0.1 * bob - 0.015 * Math.sin(t * TAU * 0.3 + 1), glance, 0.25 * roll];
  // legs: thighs forward + out, knees bent, toes a little down
  for (const s of [1, -1] as const) {
    const S = s === 1 ? 'L' : 'R';
    if (!side) {
      e[('upperLeg' + S) as BoneName] = [-T.thigh - 0.02 * bob, 0, s * T.spread];
      e[('lowerLeg' + S) as BoneName] = [T.knee + 0.08 * bob, 0, -s * T.spread * 0.4];
      e[('foot' + S) as BoneName] = [-T.knee * 0.5 + T.toe + 0.06 * Math.sin(t * 2.1 + s), 0, 0];
    } else {
      // side seat: both thighs go forward and across to the rider's left (the pelvis yaw does the rest), the shanks hang
      e[('upperLeg' + S) as BoneName] = [-T.thigh * 0.8, 0, s * T.spread * 0.4 + 0.2];
      e[('lowerLeg' + S) as BoneName] = [T.knee * 0.8, 0, 0];
      e[('foot' + S) as BoneName] = [-T.knee * 0.4 + T.toe, 0, 0];
    }
  }
  // arms: forward and down to the grip, a little give with the mount's bounce; both hands in front
  for (const s of [1, -1] as const) {
    const S = s === 1 ? 'L' : 'R';
    e[('upperArm' + S) as BoneName] = [(-T.arm + 0.12 * pitch + 0.05 * bob) * T.armK, 0, s * 0.1 * T.armK];
    e[('foreArm' + S) as BoneName] = [(-T.elbow + 0.05 * bob) * T.armK, -s * T.armIn * 0.5 * T.armK, 0];
    e[('hand' + S) as BoneName] = [-0.25 * T.armK, -s * T.armIn * 0.5 * T.armK, 0];
  }
  // ears / tail: lag behind the mount (ears fold back with the speed, the tail streams)
  const earA = 0.1 + 0.25 * m.speed01 + 0.05 * Math.sin(t * 3.1) + 0.3 * bob;
  e.earL = [-0.1 * m.speed01 - 0.2 * bob, 0, earA]; e.earR = [-0.1 * m.speed01 - 0.2 * bob, 0, -earA];
  const wag = 0.18 * Math.sin(t * TAU * 0.55) + 0.5 * roll;
  const tl = -0.25 * m.speed01 - 0.5 * pitch + 0.2 * bob;
  for (let i = 1; i <= 3; i++) e[('tail' + i) as BoneName] = [T.tailK * tl * (i === 1 ? 1 : 0.9) + T.tailLift * (i === 1 ? 1 : 0.7), T.tailK * (i === 1 ? 1 : 0.9) * wag * Math.cos(-i * 0.5), 0];
  // robe hem: the front panels ride up with the thighs and spread, flutter with the wing beat and the vertical motion
  const fl = T.flutter, up = T.hemLift * T.thigh; const wingS = Math.sin(m.flap * TAU), wingC = Math.cos(m.flap * TAU);
  for (const s of [1, -1] as const) {
    const S = s === 1 ? 'L' : 'R';
    const K = T.hemK;
    e[('hemF' + S) as BoneName] = [K * (-up * 0.75 + fl * (0.1 * wingS + 0.5 * bob)) - T.hemDrape, 0, K * s * (0.09 + T.spread * 0.4 + fl * 0.04 * wingC) + s * T.hemFlare];
    e[('hemB' + S) as BoneName] = [K * fl * (0.16 + 0.1 * wingS + 0.6 * bob + 0.4 * pitch) + T.hemBackLift, 0, K * s * (0.07 + T.spread * 0.2 + fl * 0.03 * wingC) + s * T.hemFlare];
  }
  return { e, hips: [0, T.sink + 0.006 * breath - 0.015 * bob, 0] };
}

const UPV = new Vector3(0, -1, 0);
/** 2-bone leg IK (same maths as gait.ts): the ankle of `side` (+1 = left) at model-space point `A`, the knee towards `pole` (pelvis frame). Returns the local rotations of upperLeg / lowerLeg / foot (foot kept at the world pitch `footPitch`, toe up +). */
export function legIK(d: RigDims, hipsPos: Vector3, Rp: Quaternion, side: 1 | -1, A: Vector3, pole: Vector3, footPitch = 0): { upper: Quaternion; lower: Quaternion; foot: Quaternion; reach: number } {
  const H = new Vector3((d.hipL[0] - d.x0) * side, d.hipL[1] - d.hips[1], d.hipL[2] - d.hips[2]).applyQuaternion(Rp).add(hipsPos);
  const to = A.clone().sub(H); const dist = to.length(); const dir = to.clone().normalize(); const L1 = d.L1, L2 = d.L2; const maxR = L1 + L2 - 1e-4, minR = Math.abs(L1 - L2) + 1e-3; const dd = clamp(dist, minR, maxR);
  const alpha = Math.acos(clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd), -1, 1));
  const pw = new Vector3(pole.x, pole.y, pole.z).applyQuaternion(Rp); const perp = pw.sub(dir.clone().multiplyScalar(pw.dot(dir))).normalize();
  const K = H.clone().add(dir.clone().multiplyScalar(Math.cos(alpha) * L1)).add(perp.multiplyScalar(Math.sin(alpha) * L1)); const Aact = H.clone().add(dir.clone().multiplyScalar(dd));
  const th = K.clone().sub(H).normalize(), sh = Aact.clone().sub(K).normalize();
  const qTh = new Quaternion().setFromUnitVectors(UPV, th), qSh = new Quaternion().setFromUnitVectors(UPV, sh);
  const foot = qSh.clone().invert().multiply(new Quaternion().setFromEuler(new Euler(-footPitch, 0, 0, 'YXZ')));
  return { upper: Rp.clone().invert().multiply(qTh), lower: qTh.clone().invert().multiply(qSh), foot, reach: Math.max(0, dist - maxR) };
}
