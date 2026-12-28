// Chat stage: the わざ runtime. Pure functions only: sampleWaza(script, t) -> a frame (pose, mouth, marks, camera hint); sfxBetween(script, t0, t1) -> the sound cues crossed.
// It knows nothing about three.js or the DOM: Stage3d applies the pose, tests and the validator call the same function.
import { BOUNDS, CHANNELS, REST, type Channel, type Ease, type ExtraPose, type Key, type WazaFrame, type WazaScript, type SfxId } from './types';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const E: Record<Ease, (u: number) => number> = {
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  inOut: (u) => u * u * (3 - 2 * u),
  backOut: (u) => { const c = 1.70158; const v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; },
  backIn: (u) => { const c = 1.70158; return (c + 1) * u * u * u - c * u * u; },
  bounceOut: (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) { u -= 1.5 / d; return n * u * u + 0.75; } if (u < 2.5 / d) { u -= 2.25 / d; return n * u * u + 0.9375; } u -= 2.625 / d; return n * u * u + 0.984375; },
  step: () => 0,
};
export const easeFn = (e: Ease | undefined, u: number): number => E[e ?? 'inOut'](clamp(u, 0, 1));

/** one track at time t: before the first key the first value, after the last key the last value; between keys the easing of the earlier key */
export function sampleTrack(keys: Key[] | undefined, t: number, rest: number): number {
  if (!keys || keys.length === 0) return rest;
  if (t <= keys[0][0]) return keys[0][1];
  const n = keys.length; if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0; while (i < n - 2 && t >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1]; const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
  const k = a[2] === 'step' ? 0 : E[a[2] ?? 'inOut'](u);
  return a[1] + (b[1] - a[1]) * k;
}

export type SampleOpts = {
  /** reduced motion: a quarter of the movement, no spin, no body tip beyond a nod */
  reduced?: boolean;
  /** 1 = as written; the singing player passes the stretch that fits a beat grid */
  speed?: number;
  /** amplitude scale (a style's size, the avatar's proportions); clamps stay */
  amp?: number;
};
const REDUCE = 0.25;

/** the value of every channel at t, clamped to BOUNDS */
export function channelsAt(s: WazaScript, t: number, o: SampleOpts = {}): Record<Channel, number> {
  const tt = t * (o.speed ?? 1); const k = (o.reduced ? REDUCE : 1) * (o.amp ?? 1); const out = { ...REST };
  for (const c of CHANNELS) {
    let v = sampleTrack(s.tracks[c], tt, REST[c]);
    if (o.reduced && (c === 'spin')) v = 0;
    v = REST[c] + (v - REST[c]) * k; const [lo, hi] = BOUNDS[c]; out[c] = clamp(v, lo, hi);
  }
  return out;
}
export function poseOf(c: Record<Channel, number>): ExtraPose {
  return { x: c.x, y: c.y, rot: c.lean, sx: c.sx, sy: c.sy, pitch: 0, yaw: c.spin, bodyPitch: c.bodyPitch, bodyRoll: c.bodyRoll, head: { pitch: c.headPitch, yaw: c.headYaw, roll: c.headRoll } };
}
const popK = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : Math.min(1, u * 1.2) * (1 + 0.25 * Math.sin(Math.min(1, u) * Math.PI)));
/** the whole frame at time t (seconds since the わざ began). Outside [0, dur] it is rest. */
export function sampleWaza(s: WazaScript, t: number, o: SampleOpts = {}): WazaFrame {
  const sp = o.speed ?? 1; const tt = t * sp;
  if (t < 0 || tt > s.dur) return { pose: poseOf(REST), mouth: null, marks: [], cam: { follow: 0, zoom: 1, orbit: 0 } };
  const pose = poseOf(channelsAt(s, t, o));
  const hold = s.mouth?.find(([a, b]) => tt >= a && tt < b);
  const marks: WazaFrame['marks'] = [];
  s.marks?.forEach((m, i) => { if (tt < m.at || tt > m.at + m.dur) return; const grow = popK((tt - m.at) / 0.18); const fade = clamp((m.at + m.dur - tt) / 0.25, 0, 1); const k = grow * fade * (o.reduced ? 0.8 : 1); if (k > 0.01) marks.push({ kind: m.k, k, i, side: m.side ?? (i % 2 === 0 ? 1 : -1), size: m.size ?? 1 }); });
  const zoom = s.cam?.zoom ? sampleTrack(s.cam.zoom, tt, 1) : 1; const follow = s.cam?.follow ?? 0; const orbit = s.cam?.orbit ? sampleTrack(s.cam.orbit, tt, 0) : 0;
  return { pose, mouth: hold ? hold[2] : null, marks, cam: { follow: o.reduced ? 0 : follow, zoom: o.reduced ? 1 : zoom, orbit: o.reduced ? 0 : orbit } };
}
/** the sound cues whose time lies in (t0, t1] (seconds since the わざ began, at `speed`) */
export function sfxBetween(s: WazaScript, t0: number, t1: number, speed = 1): { id: SfxId; vol: number }[] {
  return (s.sfx ?? []).filter(([at]) => at / speed > t0 && at / speed <= t1).map(([, id, v]) => ({ id, vol: v ?? 1 }));
}
/** the lowest point of the body (figure heights above the ground) under the pose: the figure is a straight stick from the feet (0) to the head top (sy), tipped about the feet; used by the ground gate */
export function lowestPoint(p: ExtraPose): number {
  const bp = p.bodyPitch ?? 0, br = p.bodyRoll ?? 0; const hh = p.sy; let low = 1e9;
  for (const f of [0, 0.35, 0.7, 1]) { const h = f * hh; low = Math.min(low, p.y + h * Math.cos(bp) * Math.cos(br)); }
  return low;
}
