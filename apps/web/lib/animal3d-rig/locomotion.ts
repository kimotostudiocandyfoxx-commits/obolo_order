// The animation state machine on top of the gait solver: idle / walk / run / turn as ONE continuous family driven by the move speed (the world speed in model heights / s),
// crossfades for explicit clip switches, look-at and additive emotes. Pure (no GL); rigPlayer.ts applies the resulting pose to the bones.
import { gaitParams, runMixOf, solveGait, type PoseOut } from './gait';
import { BONE_INDEX, NB, type RigDims, type V3 } from './skeleton';

export const CLIPS = ['idle', 'walk', 'run', 'turn'] as const;
export type ClipName = (typeof CLIPS)[number];
export type PlayOpts = { /** walk / run: world speed in heights / s; turn: yaw rate rad / s; idle: ignored */ speed?: number; /** crossfade seconds (default 0.18) */ blend?: number };
export const EMOTES = ['nod', 'shake', 'wave', 'bounce'] as const;
export type EmoteName = (typeof EMOTES)[number];
/** nominal speeds of the clips (heights / s) used when play() gets no speed */
export const CLIP_SPEED = { walk: 1.0, run: 2.6, turn: 2.2 } as const;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** additive emote offsets: bone -> euler xyz (rad), hips y (heights) at time t since the start; returns null when finished */
export function emoteAt(name: EmoteName, t: number): { add: Record<string, V3>; hipsY: number } | null {
  const D = { nod: 0.7, shake: 0.9, wave: 1.6, bounce: 0.6 }[name]; if (t >= D) return null; const e = Math.sin((Math.PI * t) / D);
  switch (name) {
    case 'nod': return { add: { head: [0.3 * Math.sin((t / D) * Math.PI * 4) * e, 0, 0], neck: [0.1 * Math.sin((t / D) * Math.PI * 4) * e, 0, 0] }, hipsY: 0 };
    case 'shake': return { add: { head: [0, 0.38 * Math.sin((t / D) * Math.PI * 6) * e, 0] }, hipsY: 0 };
    case 'wave': { const w = sstep(0, 0.25, t) * (1 - sstep(D - 0.3, D, t)); const f = Math.sin(t * 14); /* the arm goes up and a little out (a pure side raise to 2.5 rad stretches every robe into a flat cape), the forearm waves from the elbow */ return { add: { upperArmL: [-0.8 * w, 0, 0.45 * w], foreArmL: [-0.3 * w, 0, 0.5 * w * f], handL: [0, 0, 0.18 * w * f], head: [0, 0, -0.08 * w] }, hipsY: 0 }; }
    case 'bounce': return { add: { spine: [-0.08 * e, 0, 0], earL: [0, 0, 0.3 * e], earR: [0, 0, -0.3 * e] }, hipsY: 0.045 * Math.sin((t / D) * Math.PI) };
  }
}

export class Locomotion {
  phase = 0; t = 0; private moveS = 0;
  /** smoothed speed / yaw rate actually driving the gait */
  v = 0; omega = 0;
  /** gait scale (gait.ts GaitIn.gs): 1 = the clips' own size; the temple's walk C draws the figure larger and keeps B's quick feet */
  gaitScale = 1;
  private vTarget = 0; private omegaTarget = 0; private forced: ClipName | null = null;
  private lookYaw = 0; private lookPitch = 0; private lookTarget: [number, number] | null = null;
  private emote: { name: EmoteName; t0: number } | null = null;
  private prev: PoseOut | null = null; private blendT = 1; private blendDur = 0.18; private last: PoseOut | null = null;
  clip: ClipName = 'idle'; /** cycles per second of the last update (for QA / lab read-outs) */ lastF = 1;
  constructor(public dims: RigDims) {}
  /** auto mode (default): the clip follows the speed. Calling it again leaves an explicit play() */
  setMoveSpeed(v: number) { this.vTarget = Math.max(0, v); this.forced = null; this.omegaTarget = this.omegaTarget; }
  setTurnRate(w: number) { this.omegaTarget = w; }
  play(clip: ClipName, o: PlayOpts = {}) {
    if (this.last && (o.blend ?? 0.18) > 0) { this.prev = this.last; this.blendT = 0; this.blendDur = o.blend ?? 0.18; }
    this.forced = clip;
    if (clip === 'idle') { this.vTarget = 0; this.omegaTarget = 0; }
    else if (clip === 'turn') { this.vTarget = 0; this.omegaTarget = o.speed ?? CLIP_SPEED.turn; }
    else { this.vTarget = o.speed ?? CLIP_SPEED[clip]; this.omegaTarget = 0; }
  }
  /** look at a direction relative to the body (yaw + = left, pitch + = up, rad); null = look ahead */
  lookAtAngles(yaw: number | null, pitch = 0) { this.lookTarget = yaw === null ? null : [clamp(yaw, -0.7, 0.7), clamp(pitch, -0.4, 0.4)]; }
  triggerEmote(name: EmoteName) { this.emote = { name, t0: this.t }; }
  /** the speed / yaw rate have reached their targets (foot planting is exact only then) */
  get settled() { return Math.abs(this.vTarget - this.v) < 0.02 && Math.abs(this.omegaTarget - this.omega) < 0.05; }
  get moving() { return this.v > 0.05 || Math.abs(this.omega) > 0.2; }
  update(dt: number): PoseOut {
    dt = clamp(dt, 0, 0.1); this.t += dt;
    // ease the speed (a = 6 heights/s^2 up, 8 down) and the yaw rate
    const dv = this.vTarget - this.v; const a = (dv > 0 ? 3.5 : 6) * dt; this.v += clamp(dv, -a, a); const dw = this.omegaTarget - this.omega; this.omega += clamp(dw, -14 * dt, 14 * dt);
    const run = runMixOf(this.v, this.gaitScale); const turning = Math.abs(this.omega) > 0.25 && this.v < 0.3;
    this.clip = this.moving ? (turning ? 'turn' : run > 0.5 ? 'run' : 'walk') : 'idle';
    const g = gaitParams(this.v, run, this.dims, this.gaitScale); const moveT = this.v > 0.08 || Math.abs(this.omega) > 0.3 ? 1 : 0; this.moveS += clamp(moveT - this.moveS, -dt * 5, dt * 8); const move = sstep(0, 1, this.moveS);
    this.lastF = g.f; if (move > 0.001 || this.moveS > 0) this.phase = (this.phase + g.f * dt) % 1;
    const k = 1 - Math.exp(-dt * 9); const ty = this.lookTarget?.[0] ?? 0, tp = this.lookTarget?.[1] ?? 0; this.lookYaw += (ty - this.lookYaw) * k; this.lookPitch += (tp - this.lookPitch) * k;
    let add: Record<string, V3> | undefined; let hipsY = 0;
    if (this.emote) { const e = emoteAt(this.emote.name, this.t - this.emote.t0); if (e) { add = e.add; hipsY = e.hipsY; } else this.emote = null; }
    // walk -> run: the contact pattern (duty factor) changes, so both gaits are solved at the same phase and cross-faded by the run mix (a continuous run mix would flip a leg from stance to swing in one frame)
    const gi = { gs: this.gaitScale, v: this.v, omega: this.omega, run: 0, phase: this.phase, t: this.t, move, lookYaw: this.lookYaw, lookPitch: this.lookPitch, add };
    let p = solveGait(this.dims, gi); if (run > 0.002) { const pr = solveGait(this.dims, { ...gi, run: 1 }); p = run > 0.998 ? pr : blendPose(p, pr, run); }
    p.hips[1] += hipsY;
    let out = p;
    if (this.prev && this.blendT < 1) { this.blendT = Math.min(1, this.blendT + dt / this.blendDur); out = blendPose(this.prev, p, sstep(0, 1, this.blendT)); if (this.blendT >= 1) this.prev = null; }
    this.last = out; return out;
  }
  /** the pose of the last update() (stance flags, ankle targets: QA / lab read-outs) */
  get lastPose(): PoseOut | null {
    return this.last;
  }
}
/** nlerp blend of two poses (w = weight of b) */
export function blendPose(a: PoseOut, b: PoseOut, w: number): PoseOut {
  const q = new Float32Array(NB * 4);
  for (let i = 0; i < NB; i++) { const o = i * 4; let d = a.q[o] * b.q[o] + a.q[o + 1] * b.q[o + 1] + a.q[o + 2] * b.q[o + 2] + a.q[o + 3] * b.q[o + 3]; const s = d < 0 ? -1 : 1; let l = 0; for (let c = 0; c < 4; c++) { q[o + c] = a.q[o + c] * (1 - w) + b.q[o + c] * s * w; l += q[o + c] ** 2; } l = Math.sqrt(l) || 1; for (let c = 0; c < 4; c++) q[o + c] /= l; }
  const m = (x: V3, y: V3): V3 => [x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w, x[2] + (y[2] - x[2]) * w];
  return { q, hips: m(a.hips, b.hips), ankle: [m(a.ankle[0], b.ankle[0]), m(a.ankle[1], b.ankle[1])], stance: b.stance, reachErr: b.reachErr };
}
void BONE_INDEX;
