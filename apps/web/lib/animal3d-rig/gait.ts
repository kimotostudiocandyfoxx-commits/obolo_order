// Procedural locomotion for the common skeleton: one analytic gait (idle -> walk -> run is a continuous family) with 2-bone leg IK so planted feet do not slide.
// Pure maths (three's Vector3 / Quaternion only, no GL): sampled by the runtime (rigPlayer.ts), by the lab and by the tests. Units: model heights (1 = the figure), seconds, radians.
//
// Ground-frame bookkeeping: the figure's root moves forward (+z) at speed v and turns at omega (rad/s, + = left). A stance foot is fixed in the GROUND frame, so in the body frame its ankle runs
// backwards along p(ts) = Rot(-omega ts) * (P_td - (0, v ts)); the swing foot is a cubic Hermite from the end of that path to the next touchdown whose end tangents equal the stance velocities
// (C1: no snap at lift-off / touchdown). The pelvis height is the highest the legs can reach (min over legs of ankleY + sqrt(Rmax^2 - dist^2)) so the legs never over-extend (that would lift the planted foot).
import { Euler, Quaternion, Vector3 } from 'three';
import { BONE_INDEX, NB, type RigDims, type V3 } from './skeleton';

export type GaitIn = {
  /** forward speed in model heights / s (>= 0) and yaw rate (rad/s, + = turning left) */
  v: number; omega: number;
  /** 0 = walk .. 1 = run (shorter ground contact, flight phase, lean, higher lift) */
  run: number;
  /** gait phase (cycles): leg L at phase, leg R at phase + 0.5 */
  phase: number;
  /** seconds (idle drift / secondary motion), 0..1 how much of the gait (vs standing idle) is applied */
  t: number; move: number;
  /** head look-at offsets (rad) added on top (yaw + = to the animal's left, pitch + = up) */
  lookYaw?: number; lookPitch?: number;
  /** gait scale (default 1): the figure is drawn `gs` times larger than the clips' own size and keeps the cadence / run mix it would have at its natural size (v * gs): shorter hops, same quick feet (temple walk C) */
  gs?: number;
  /** extra emote offsets (per bone, euler xyz radians), added at the end */
  add?: Partial<Record<string, V3>>;
};
export type GaitParams = { f: number; beta: number; halfStride: number; lift: number; Rmax: number; run: number };
export type PoseOut = {
  /** local rotation of every bone (BONE_NAMES order), xyzw */
  q: Float32Array;
  /** hips translation offset from its rest position (model space) */
  hips: V3;
  /** per leg: ankle target (model space), foot on the ground (stance) flag, ankle reach error (>0: the leg could not reach = the foot lifts / slides) */
  ankle: [V3, V3]; stance: [boolean, boolean]; reachErr: [number, number];
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const frac = (x: number) => x - Math.floor(x);

/** cadence / stride of the gait for a speed (heights / s) */
export function gaitParams(v: number, run: number, d: RigDims, gs = 1): GaitParams {
  const vb = v * gs; // the speed in natural-size heights / s: the cadence follows it; the stride (v beta / 2f) is then 1 / gs of the natural one, in figure heights
  const Rmax = 0.92 * (d.L1 + d.L2); const beta = lerp(0.62, 0.4, run);
  const Smax = lerp(0.115, 0.15, run); // longest half stride (the legs are short: chibi)
  const fWalk = 0.95 + 0.7 * vb; const f = clamp(Math.max(fWalk, (vb * beta) / (2 * Smax)), 0.8, 6.5);
  return { f, beta, halfStride: (v * beta) / (2 * f), lift: lerp(0.032, 0.06, run), Rmax, run };
}
/** gait mix by speed: 0 = walk .. 1 = run (smooth between 1.7 and 2.6 heights / s) */
export const runMixOf = (v: number, gs = 1) => sstep(1.7, 2.6, v * gs);

const tmpQ = new Quaternion(), tmpQ2 = new Quaternion(), tmpQ3 = new Quaternion(), tmpV = new Vector3(), tmpV2 = new Vector3(), UP = new Vector3(0, -1, 0);
const eul = (x: number, y: number, z: number, out: Quaternion, order: 'XYZ' | 'YXZ' = 'YXZ') => out.setFromEuler(new Euler(x, y, z, order));

/** ankle trajectory of one leg in the body frame: [x, y, z], pitch (toe up +), stance flag, cycle position u */
export function footTrack(side: 1 | -1, phase: number, g: GaitParams, d: RigDims, v: number, omega: number, extraLift = 1): { p: V3; pitch: number; stance: boolean; u: number } {
  const u = frac(phase + (side === 1 ? 0 : 0.5)); const T = 1 / g.f; const Ts = g.beta * T, Tw = (1 - g.beta) * T;
  const hx = d.hipL[0] - d.x0; const zc = d.ankleL[2];
  const S = g.halfStride; const Ptd: [number, number] = [side * hx, zc + S];
  const stanceAt = (ts: number): [number, number] => { const a = -omega * ts; const px = Ptd[0], pz = Ptd[1] - v * ts; return [px * Math.cos(a) + pz * Math.sin(a), -px * Math.sin(a) + pz * Math.cos(a)]; };
  if (u < g.beta) { const ts = u * T; const [x, z] = stanceAt(ts); return { p: [d.x0 + x, d.ankleY, z], pitch: 0, stance: true, u }; }
  const w = (u - g.beta) / (1 - g.beta); const e = 1e-3;
  const P0 = stanceAt(Ts), P0b = stanceAt(Ts - e), P1 = stanceAt(0), P1b = stanceAt(e);
  const m0 = [((P0[0] - P0b[0]) / e) * Tw, ((P0[1] - P0b[1]) / e) * Tw], m1 = [((P1b[0] - P1[0]) / e) * Tw, ((P1b[1] - P1[1]) / e) * Tw];
  const h00 = 2 * w ** 3 - 3 * w ** 2 + 1, h10 = w ** 3 - 2 * w ** 2 + w, h01 = -2 * w ** 3 + 3 * w ** 2, h11 = w ** 3 - w ** 2;
  const x = h00 * P0[0] + h10 * m0[0] + h01 * P1[0] + h11 * m1[0], z = h00 * P0[1] + h10 * m0[1] + h01 * P1[1] + h11 * m1[1];
  const win = (a: number, b: number) => { const t = clamp((w - a) / (b - a), 0, 1); return Math.sin(Math.PI * t) ** 2; };
  const y = d.ankleY + g.lift * extraLift * Math.sin(Math.PI * w) ** 1.15;
  const pitch = -0.38 * win(0, 0.4) + 0.28 * win(0.6, 1);
  return { p: [d.x0 + x, y, z], pitch, stance: false, u };
}

/** the pose of the whole body for one instant */
export function solveGait(d: RigDims, g: GaitIn): PoseOut {
  const gp = gaitParams(g.v, g.run, d, g.gs ?? 1); const move = clamp(g.move, 0, 1);
  const q = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) q[i * 4 + 3] = 1;
  const setQ = (name: keyof typeof BONE_INDEX, qq: Quaternion) => { const o = BONE_INDEX[name] * 4; q[o] = qq.x; q[o + 1] = qq.y; q[o + 2] = qq.z; q[o + 3] = qq.w; };
  const setE = (name: keyof typeof BONE_INDEX, x: number, y: number, z: number) => { eul(x, y, z, tmpQ); setQ(name, tmpQ); };
  const T = d.gait; const run = g.run; const sw = (side: 1 | -1) => (side === 1 ? 'L' : 'R');
  // ---- feet
  const tr = [footTrack(1, g.phase, gp, d, g.v, g.omega), footTrack(-1, g.phase, gp, d, g.v, g.omega)];
  // standing: both feet at their rest ankle (blend by move)
  const restAnkle = (side: 1 | -1): V3 => [d.x0 + side * (d.ankleL[0] - d.x0), d.ankleY, d.ankleL[2]];
  const ank: [V3, V3] = [0, 1].map((i) => { const s = (i === 0 ? 1 : -1) as 1 | -1; const r = restAnkle(s), p = tr[i].p; return [lerp(r[0], p[0], move), lerp(r[1], p[1], move), lerp(r[2], p[2], move)] as V3; }) as [V3, V3];
  const pitchF = [tr[0].pitch * move, tr[1].pitch * move];
  // ---- pelvis height: as high as both legs can reach, never above the rest height
  const hxr = d.hipL[0] - d.x0; const restH = d.hips[1];
  const reachH = (i: number) => { const hipx = d.x0 + (i === 0 ? hxr : -hxr); const dx = ank[i][0] - hipx, dz = ank[i][2] - d.hipL[2]; const r2 = gp.Rmax ** 2 - dx * dx - dz * dz; return ank[i][1] + Math.sqrt(Math.max(0.0005, r2)) - (d.hipL[1] - d.hips[1]); };
  const k = 80; const sm = -Math.log(Math.exp(-k * reachH(0)) + Math.exp(-k * reachH(1)) + Math.exp(-k * (restH + 0.004))) / k;
  let hy = sm;
  // flight (run): both feet off the ground -> the pelvis arcs up
  const fl = (u: number) => { const b = gp.beta; if (b >= 0.5) return 0; const a = u - b; return a > 0 && a < 0.5 - b ? Math.sin((Math.PI * a) / (0.5 - b)) ** 2 : 0; };
  const flight = Math.max(fl(frac(g.phase)), fl(frac(g.phase + 0.5)));
  hy += move * run * 0.03 * flight;
  const idleBreath = Math.sin(g.t * 2 * Math.PI * 0.28);
  hy = lerp(restH + 0.0015 * idleBreath, hy, move);
  const cL = clamp((ank[0][2] - d.ankleL[2]) / 0.12, -1.4, 1.4), cR = clamp((ank[1][2] - d.ankleL[2]) / 0.12, -1.4, 1.4);
  // sway toward the stance foot (the foot is fixed, the pelvis moves)
  const sway = 0.012 * (1 - 0.5 * run) * move * Math.cos(2 * Math.PI * (g.phase - gp.beta / 2));
  const idleSway = (1 - move) * 0.003 * Math.sin(g.t * 2 * Math.PI * 0.11);
  const ox = sway + idleSway, oz = move * (run * 0.015);
  const yaw = -0.11 * move * (cL - cR) * 0.5 * (1 + run * 0.4) + g.omega * 0.0; // pelvis twist: the forward leg's hip goes forward
  const roll = -0.035 * move * Math.cos(2 * Math.PI * (g.phase - gp.beta / 2)) * (1 - 0.3 * run) + (1 - move) * 0.01 * Math.sin(g.t * 2 * Math.PI * 0.11);
  const lean = move * run * 0.2 + move * (1 - run) * 0.04 - (1 - move) * 0.0; // forward lean (rad) about x: negative x-rotation tips the head forward
  const Rp = eul(-lean * 0.35, yaw, roll, new Quaternion()); setQ('hips', Rp);
  const hipsPos = new Vector3(d.hips[0] + ox, hy, d.hips[2] + oz);
  // ---- legs: 2-bone IK
  const legQ: Record<string, Quaternion> = {}; const reachErr: [number, number] = [0, 0];
  const RpInv = Rp.clone().invert();
  for (let i = 0; i < 2; i++) {
    const s: 1 | -1 = i === 0 ? 1 : -1; const S = sw(s);
    const hipJoint = tmpV.set(d.hipL[0] - d.x0, d.hipL[1] - d.hips[1], d.hipL[2] - d.hips[2]); hipJoint.x *= s; hipJoint.applyQuaternion(Rp).add(hipsPos);
    const H = new Vector3(hipJoint.x, hipJoint.y, hipJoint.z);
    const A = new Vector3(...ank[i]); const to = A.clone().sub(H); let dist = to.length(); const dir = to.clone().normalize();
    const L1 = d.L1, L2 = d.L2; const maxR = L1 + L2 - 1e-4, minR = Math.abs(L1 - L2) + 1e-3; const dd = clamp(dist, minR, maxR); reachErr[i] = Math.max(0, dist - maxR);
    const cosA = clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd), -1, 1); const alpha = Math.acos(cosA);
    // pole: the knee points forward (+z of the pelvis), slightly out
    const pole = tmpV2.set(0.12 * s, 0, 1).applyQuaternion(Rp); const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const K = H.clone().add(dir.clone().multiplyScalar(Math.cos(alpha) * L1)).add(perp.multiplyScalar(Math.sin(alpha) * L1));
    const Aact = H.clone().add(dir.clone().multiplyScalar(dd));
    const th = K.clone().sub(H).normalize(), sh = Aact.clone().sub(K).normalize();
    const qTh = new Quaternion().setFromUnitVectors(UP, th), qSh = new Quaternion().setFromUnitVectors(UP, sh);
    legQ['upperLeg' + S] = RpInv.clone().multiply(qTh); legQ['lowerLeg' + S] = qTh.clone().invert().multiply(qSh);
    const qFoot = eul(-pitchF[i], 0, 0, new Quaternion()); legQ['foot' + S] = qSh.clone().invert().multiply(qFoot);
  }
  for (const [n, qq] of Object.entries(legQ)) setQ(n as keyof typeof BONE_INDEX, qq);
  // ---- spine / chest: counter-twist, breathing, lean
  const breath = Math.sin(g.t * 2 * Math.PI * 0.28) * (1 - 0.7 * move);
  const bob = (hy - restH) / 0.03; // -1..0
  setE('spine', -(lean * 0.4) + 0.006 * breath, -yaw * 0.5, -roll * 0.5);
  setE('chest', -(lean * 0.25) + 0.012 * breath + 0.02 * move * bob, -yaw * 0.7, -roll * 0.4);
  // ---- head / neck: stay level against the lean, a nod with the bounce, + look-at
  const idleLook = (1 - move) * 0.06 * Math.sin(g.t * 2 * Math.PI * 0.07);
  setE('neck', lean * 0.35 - 0.015 * bob * move, yaw * 0.5 + 0.5 * (g.lookYaw ?? 0), roll * 0.5);
  setE('head', lean * 0.3 + 0.02 * bob * move - 0.5 * (g.lookPitch ?? 0), yaw * 0.4 + idleLook + 0.5 * (g.lookYaw ?? 0), roll * 0.3);
  // ---- arms: swing against the legs
  const armA = 0.24 * T.armSwing * (1 + 0.5 * run); const baseBend = 0.06 + 0.5 * run;
  const avg = (cL + cR) / 2;
  for (const s of [1, -1] as const) {
    const S = sw(s); const opp = s === 1 ? cR : cL; const F = move * armA * lerp(-opp, -avg, T.armCouple) * (0.6 + 0.4 * Math.min(1, g.v / 1.2));
    const flex = (baseBend + 0.35 * Math.max(0, F) * 2) * T.armSwing * move + (1 - move) * 0.0;
    const roll2 = s * 0.01 * move; // (no abduction: it opens a gap between the sleeve and the robe body)
    const idleArm = (1 - move) * 0.015 * Math.sin(g.t * 2 * Math.PI * 0.28 + s);
    const ap = T.armPose; setE('upperArm' + S as keyof typeof BONE_INDEX, -F + idleArm + (ap?.[0] ?? 0), s * (ap?.[1] ?? 0), roll2 + s * (ap?.[2] ?? 0));
    setE('foreArm' + S as keyof typeof BONE_INDEX, -flex * 0.7 + (ap?.[3] ?? 0), s * (ap?.[4] ?? 0), s * (ap?.[5] ?? 0));
    setE('hand' + S as keyof typeof BONE_INDEX, -flex * 0.2 + 0.1 * F, 0, 0);
  }
  // ---- ears / tail: secondary motion (lagged against the bounce, a wag with the steps)
  const bobAt = (ph: number) => Math.cos(4 * Math.PI * (ph - gp.beta / 2));
  const eLag = bobAt(g.phase - 0.14) * move; const eIdle = (1 - move) * (0.05 * Math.sin(g.t * 2 * Math.PI * 0.35) + (frac(g.t * 0.17) < 0.04 ? 0.18 * Math.sin(g.t * 60) : 0));
  const earA = T.ear * (0.2 * eLag * (0.6 + 0.4 * Math.min(1, g.v)) + eIdle);
  setE('earL', -0.05 * run * move, 0, earA); setE('earR', -0.05 * run * move, 0, -earA);
  const wag = T.tail * (move * 0.32 * Math.sin(2 * Math.PI * g.phase) + (1 - move) * 0.2 * Math.sin(g.t * 2 * Math.PI * 0.6));
  const tl = T.tail * (move * (-0.12 - 0.25 * run + 0.1 * Math.cos(4 * Math.PI * (g.phase - 0.1))) + (1 - move) * 0.03 * breath);
  for (let i = 1; i <= 3; i++) setE(('tail' + i) as keyof typeof BONE_INDEX, tl * (i === 1 ? 1 : 0.8), (i === 1 ? 1 : 0.9) * (wag * Math.cos(-i * 0.5) + 0.12 * Math.sin(2 * Math.PI * g.phase - i * 0.9) * move * T.tail), 0);
  // ---- robe hem: swings with the legs (the front panels with their leg, the back panels a little less, lagging), flares sideways
  for (const s of [1, -1] as const) {
    const S = sw(s); const f = clamp(legFwd(legQ['upperLeg' + S], Rp), -0.5, 0.5); const h = T.hem; const flare = s * (0.03 + 0.07 * Math.abs(f)) * h;
    setE(('hemF' + S) as keyof typeof BONE_INDEX, -f * 0.45 * h, 0, flare); setE(('hemB' + S) as keyof typeof BONE_INDEX, -f * 0.32 * h, 0, flare * 0.8);
  }
  // ---- additive emotes
  if (g.add) for (const [n, e] of Object.entries(g.add) as [string, V3][]) { const o = BONE_INDEX[n as keyof typeof BONE_INDEX] * 4; tmpQ3.set(q[o], q[o + 1], q[o + 2], q[o + 3]); eul(e[0], e[1], e[2], tmpQ2); tmpQ3.multiply(tmpQ2); q[o] = tmpQ3.x; q[o + 1] = tmpQ3.y; q[o + 2] = tmpQ3.z; q[o + 3] = tmpQ3.w; }
  return { q, hips: [hipsPos.x - d.hips[0], hipsPos.y - d.hips[1], hipsPos.z - d.hips[2]], ankle: ank, stance: [tr[0].stance, tr[1].stance], reachErr };
}
/** forward angle (rad, + = the thigh swung forward) of a leg from its world rotation (pelvis * local) */
function legFwd(local: Quaternion, pelvis: Quaternion): number { const w = pelvis.clone().multiply(local); const v = tmpV.set(0, -1, 0).applyQuaternion(w); return Math.atan2(v.z, -v.y); }
