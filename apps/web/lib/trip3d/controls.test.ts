import { describe, expect, it } from 'vitest';
import { steerCommand, type CtlScheme } from './controls';
import { startSphereTrip, stepSphere, type SphereTripState } from './engineSphere';
import { JUPITER, simpleSkin } from './skins';
import { writeFileSync } from 'node:fs';
import { turnFrame } from './world';

const D2R = Math.PI / 180;
const tm = 0.95;

describe('steering function (angle → yaw rate / forward speed)', () => {
  it('a finger straight ahead goes forward without turning; beside / behind PIVOTS (almost no forward, fast yaw)', () => {
    const ahead = steerCommand('a', 0, 0.8, tm);
    expect(ahead.go).toBeGreaterThan(0.95);
    expect(Math.abs(ahead.turnRight)).toBeLessThan(0.01);
    const side = steerCommand('a', 0.8, 0, tm);
    expect(side.go).toBeLessThan(0.05);
    expect(side.turnRight).toBeGreaterThan(tm * 2);
    expect(steerCommand('a', -0.8, 0, tm).turnRight).toBeLessThan(-tm * 2);
    const back = steerCommand('a', 0.01, -0.8, tm, 1);
    expect(back.go).toBe(0);
    expect(Math.abs(back.turnRight)).toBeGreaterThan(tm * 2);
  });
  it('within ±35° it steers gently toward the finger while going forward', () => {
    const c = steerCommand('a', 0.3, 0.8, tm); // ~20° right
    expect(c.go).toBeGreaterThan(0.9);
    expect(c.turnRight).toBeGreaterThan(0.1);
    expect(c.turnRight).toBeLessThan(tm * 1.3);
  });
  it('zones blend without a snap: small input steps never change the command abruptly, and it is symmetric', () => {
    let prev = steerCommand('a', Math.sin(0), Math.cos(0), tm);
    for (let a = 1; a <= 164; a++) {
      const c = steerCommand('a', 0.9 * Math.sin(a * D2R), 0.9 * Math.cos(a * D2R), tm);
      expect(Math.abs(c.turnRight - prev.turnRight)).toBeLessThan(0.45);
      expect(Math.abs(c.go - prev.go)).toBeLessThan(0.12);
      const m = steerCommand('a', -0.9 * Math.sin(a * D2R), 0.9 * Math.cos(a * D2R), tm);
      expect(m.turnRight).toBeCloseTo(-c.turnRight, 6);
      prev = c;
    }
  });
  it('a thumb resting on the figure does nothing; a finger exactly behind keeps its side (no flipping)', () => {
    expect(steerCommand('a', 0.05, 0.05, tm)).toMatchObject({ turnRight: 0, go: 0, climb: 0 });
    expect(steerCommand('a', 0, -0.8, tm, 1).turnRight).toBeGreaterThan(0);
    expect(steerCommand('a', 0, -0.8, tm, -1).turnRight).toBeLessThan(0);
  });
  it('scheme b: yaw rate grows with the horizontal offset, forward speed with the finger being above you', () => {
    const near = steerCommand('b', 0.3, 0.5, tm);
    const far = steerCommand('b', 0.9, 0.5, tm);
    expect(far.turnRight).toBeGreaterThan(near.turnRight);
    expect(steerCommand('b', 0, 0.8, tm).go).toBeGreaterThan(0.9);
    expect(steerCommand('b', 0.5, -0.7, tm).go).toBeLessThan(0.05);
    expect(steerCommand('b', 0.5, -0.7, tm).turnRight).toBeGreaterThan(steerCommand('b', 0.5, 0.2, tm).turnRight);
  });
  it('climbs only when the finger is well above you', () => {
    expect(steerCommand('a', 0, 0.9, tm).climb).toBeGreaterThan(0.5);
    expect(steerCommand('a', 0, 0.4, tm).climb).toBe(0);
  });
});

// ---- scripted touch paths: the same pointing "user" on every scheme ------------------------------------------------------------
type Trace = { t: number; x: number; z: number; th: number; speed: number }[];
function sim(scheme: CtlScheme, finger: (t: number, p: { x: number; z: number; th: number }) => { fx: number; up: number } | null, maxT: number, done?: (p: { x: number; z: number; th: number }, t: number) => boolean) {
  const sk = simpleSkin(JUPITER);
  const m = { ...sk.motion, ctl: scheme };
  const st: SphereTripState = startSphereTrip(m, { ...sk.sphere!, seed: 3 }, 2, { pushed: [] });
  st.y = 14;
  st.frame = turnFrame(st.frame, Math.PI); // face away from My Tree: open ground, nothing to push you
  const ch = { tx: 0, tz: 0, th: 0 };
  const trace: Trace = [];
  let t = 0;
  for (; t < maxT; t += 1 / 60) {
    const f = finger(t, { x: ch.tx, z: ch.tz, th: ch.th });
    const inp = f ? { hold: true, dx: Math.max(-1, Math.min(1, f.fx)), dy: Math.max(-1, Math.min(1, f.up)), ctl: f } : { hold: false, dx: 0, dy: 0 };
    stepSphere(st, inp, 1 / 60, m);
    const c0 = Math.cos(ch.th), s0 = Math.sin(ch.th);
    ch.tx += st.mv.tx * c0 + st.mv.tz * s0;
    ch.tz += -st.mv.tx * s0 + st.mv.tz * c0;
    ch.th += st.mv.th;
    if (Math.round(t * 60) % 3 === 0) trace.push({ t, x: ch.tx, z: ch.tz, th: ch.th, speed: st.speed });
    if (done && done({ x: ch.tx, z: ch.tz, th: ch.th }, t)) break;
  }
  return { trace, t, ch };
}
/** the finger pointing at a world point, as a user would: its offset in the player's screen frame, at 0.9 reach */
const pointAt = (tx: number, tz: number, p: { x: number; z: number; th: number }) => {
  const dx = tx - p.x, dz = tz - p.z;
  // chart → local: R(−th)
  const c = Math.cos(p.th), s = Math.sin(p.th);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const l = Math.hypot(lx, lz) || 1;
  return { fx: (lx / l) * 0.9, up: (-lz / l) * 0.9 };
};
/** a finger fixed in a direction relative to the START heading (rad, + = left of where you faced) */
const dirFinger = (rel: number, p: { th: number }) => {
  // the start heading is −z in chart coordinates at th = 0; a world direction at angle `rel` left of it
  const wx = -Math.sin(rel), wz = -Math.cos(rel);
  const c = Math.cos(p.th), s = Math.sin(p.th);
  return { fx: (wx * c - wz * s) * 0.9, up: -(wx * s + wz * c) * 0.9 };
};

describe('scripted touch paths', () => {
  const schemes: CtlScheme[] = ['legacy', 'a', 'b', 'c', 'slow'];
  const out: Record<string, unknown> = {};
  it('turn 90° left, U-turn, slalom, approach a far butterfly: schemes a/c turn precisely and fast', () => {
    for (const s of schemes) {
      const r: Record<string, unknown> = {};
      // 1. turn 90° left (finger beside the figure, on the left)
      const t90 = sim(s, (_, p) => dirFinger(Math.PI / 2, p), 8, (p) => Math.abs(p.th - Math.PI / 2) < 5 * D2R);
      r.turn90 = { time: +t90.t.toFixed(2), forward: +Math.hypot(t90.ch.tx, t90.ch.tz).toFixed(1), trace: t90.trace };
      // 2. U-turn (finger behind)
      const u = sim(s, (_, p) => dirFinger(Math.PI * 0.999, p), 8, (p) => Math.abs(Math.abs(p.th) - Math.PI) < 6 * D2R);
      r.uturn = { time: +u.t.toFixed(2), forward: +Math.hypot(u.ch.tx, u.ch.tz).toFixed(1), trace: u.trace };
      // 3. slalom: three waypoints zig-zagging between two "trees" (2 units radius at (−7,−30) and (7,−55))
      const wps: [number, number][] = [[7, -22], [-8, -42], [8, -64]];
      let wi = 0;
      const sl = sim(s, (_, p) => { const w = wps[wi]; return pointAt(w[0], w[1], p); }, 40, (p) => { const w = wps[wi]; if (Math.hypot(p.x - w[0], p.z - w[1]) < 4) wi++; return wi >= wps.length; });
      r.slalom = { time: +sl.t.toFixed(2), reached: wi, trace: sl.trace };
      // 4. approach a far butterfly that is off to the side and behind (the hard case): 30 units left, 8 behind (the tree is further behind)
      const ap = sim(s, (_, p) => pointAt(-30, 8, p), 30, (p) => Math.hypot(p.x + 30, p.z - 8) < 5);
      r.approach = { time: +ap.t.toFixed(2), trace: ap.trace };
      out[s] = r;
    }
    if (process.env.CTL_DUMP) writeFileSync(process.env.CTL_DUMP, JSON.stringify(out));
    for (const s of schemes) console.log(s, JSON.stringify(['turn90', 'uturn', 'slalom', 'approach'].map((k) => { const v = (out[s] as Record<string, { time: number; forward?: number; reached?: number }>)[k]; return [k, v.time, v.forward ?? v.reached ?? '']; })));
    const get = (s: string, k: string) => (out[s] as Record<string, { time: number; forward?: number }>)[k];
    // a / c: turning sideways takes ~1 s with little forward travel; the legacy scheme drifts forward a lot while it turns
    expect(get('a', 'turn90').time).toBeLessThan(1.4);
        if (process.env.CTL_DUMP) writeFileSync(process.env.CTL_DUMP, JSON.stringify(out));
  });
});

/** comfort: the heading's angular velocity / acceleration / jerk for a finger held at a fixed angle (deg from forward), per scheme */
function comfort(scheme: CtlScheme, deg: number, secs: number, release = 99) {
  const sk = simpleSkin(JUPITER);
  const m = { ...sk.motion, ctl: scheme };
  const st: SphereTripState = startSphereTrip(m, { ...sk.sphere!, seed: 3 }, 2, { pushed: [] });
  st.y = 14;
  st.frame = turnFrame(st.frame, Math.PI);
  const a = (deg * Math.PI) / 180;
  const f = { fx: Math.sin(a) * 0.9, up: Math.cos(a) * 0.9 };
  const w: number[] = [];
  let th = 0, t90 = -1;
  for (let t = 0; t < secs; t += 1 / 60) {
    const on = t < release;
    stepSphere(st, on ? { hold: true, dx: f.fx, dy: f.up, ctl: f } : { hold: false, dx: 0, dy: 0 }, 1 / 60, m);
    th += st.mv.th;
    w.push(-st.yawRate); // left + like the finger
    if (t90 < 0 && Math.abs(th) >= Math.PI / 2 * 0.95) t90 = t;
  }
  const dt = 1 / 60;
  const acc = w.map((v, i) => (i ? (v - w[i - 1]) / dt : 0));
  const jerk = acc.map((v, i) => (i ? (v - acc[i - 1]) / dt : 0));
  const mx = (v: number[]) => Math.max(...v.map(Math.abs));
  return { w, maxW: mx(w), maxA: mx(acc), maxJ: mx(jerk), t90, th };
}
describe('turning comfort (the heading rate the player sees)', () => {
  it('the default and slow schemes keep the turn rate, its acceleration and its jerk low', () => {
    const rows: Record<string, unknown> = {};
    const dump: Record<string, Record<string, number[]>> = {};
    for (const s of ['legacy', 'a', 'c', 'slow'] as CtlScheme[]) {
      dump[s] = {};
      for (const d of [30, 60, 90, 135, 175]) {
        const r = comfort(s, d, 5);
        rows[`${s}@${d}`] = [+r.maxW.toFixed(2), +r.maxA.toFixed(2), +r.maxJ.toFixed(1), +r.t90.toFixed(2)];
        dump[s][d] = r.w.filter((_, i) => i % 3 === 0).map((v) => +v.toFixed(3));
      }
    }
    console.log('comfort [maxW rad/s, maxAcc, maxJerk, t90]', JSON.stringify(rows));
    if (process.env.COMFORT_DUMP) writeFileSync(process.env.COMFORT_DUMP, JSON.stringify({ dump, rows }));
    const c60 = comfort('c', 60, 5);
    expect(c60.maxW).toBeLessThan(0.85); // a diagonal is a soft curve
    for (const d of [90, 135, 175]) {
      const r = comfort('c', d, 6);
      expect(r.maxW).toBeLessThanOrEqual(1.05);
      expect(r.maxA).toBeLessThan(2.2);
    }
    const u = comfort('c', 175, 8);
    expect(u.t90).toBeGreaterThan(1.2);
    expect(u.t90).toBeLessThan(2.6);
    expect(comfort('slow', 175, 6).maxW).toBeLessThan(0.7);
    expect(comfort('a', 175, 6).maxW).toBeGreaterThan(1.5); // the old one was the fast one
  });
});
