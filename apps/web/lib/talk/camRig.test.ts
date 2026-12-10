import { describe, expect, it } from 'vitest';
import { arcNudge, camSpeed, driftK, restCam, settled, snapCam, speedBlur, stepCam, zoomAbout, type Cam, type CamMotion, type CamState } from './camRig';

const PUSH_IN: CamMotion = { ms: 380, bounce: 0.3 };
const GLIDE: CamMotion = { ms: 780, bounce: 0 };
const IN: Cam = { x: -420, y: -260, s: 2.2 };

/** run the camera at 60 fps, returning every frame */
function frames(c: CamState, to: Cam | ((i: number) => Cam), n: number, m: CamMotion | ((i: number) => CamMotion), dt = 1000 / 60): CamState[] {
  const out: CamState[] = [];
  for (let i = 0; i < n; i++) {
    c = stepCam(c, typeof to === 'function' ? to(i) : to, dt, typeof m === 'function' ? m(i) : m);
    out.push(c);
  }
  return out;
}
/** the largest move of the face point between two frames (px), and the largest change of that move (a jolt) */
function jolt(fs: CamState[], at = { x: 200, y: 300 }) {
  const pos = fs.map((c) => ({ x: c.x + c.s * at.x, y: c.y + c.s * at.y }));
  const steps = pos.slice(1).map((p, i) => Math.hypot(p.x - pos[i].x, p.y - pos[i].y));
  const accel = steps.slice(1).map((d, i) => Math.abs(d - steps[i]));
  return { maxStep: Math.max(...steps), maxAccel: Math.max(...accel) };
}

describe('the camera rig: one spring for the whole frame', () => {
  it('pushes in from rest and settles on the mark (a little overshoot, then still)', () => {
    const fs = frames(restCam(), IN, 90, PUSH_IN);
    const peak = Math.max(...fs.map((c) => c.s));
    expect(peak).toBeGreaterThan(IN.s);
    expect(peak).toBeLessThan(IN.s * 1.12);
    expect(settled(fs[fs.length - 1], IN)).toBe(true);
    // most of the way there inside the push's time
    const at = fs[Math.round(0.38 * 60)];
    expect((at.s - 1) / (IN.s - 1)).toBeGreaterThan(0.8);
  });

  it('a new target mid-move keeps the speed: no stop, no jump (the interruption the client saw)', () => {
    const other: Cam = { x: -60, y: -240, s: 2.0 };
    const fs = frames(restCam(), (i) => (i < 9 ? IN : other), 80, (i) => (i < 9 ? PUSH_IN : GLIDE));
    // the frame where the target changed moves about as much as the one before it (speed carried over)
    const d = (a: CamState, b: CamState) => Math.hypot(b.x - a.x, b.y - a.y) + Math.abs(b.s - a.s) * 400;
    const before = d(fs[7], fs[8]);
    const after = d(fs[8], fs[9]);
    expect(after).toBeGreaterThan(before * 0.6);
    expect(after).toBeLessThan(before * 1.6);
    // and nowhere a single-frame leap
    expect(jolt(fs).maxAccel).toBeLessThan(40);
  });

  it('pulling out between lines and pushing straight back in never resets the stage', () => {
    let c = frames(restCam(), IN, 40, PUSH_IN).pop()!;
    const out = frames(c, { x: 0, y: 0, s: 1 }, 10, GLIDE);
    c = out[out.length - 1];
    expect(c.s).toBeGreaterThan(1.1); // still on its way out: the next push starts from here, not from 1×
    const back = frames(c, { x: -380, y: -250, s: 2.1 }, 40, PUSH_IN);
    const all = [...out, ...back];
    for (const f of all) expect(Number.isFinite(f.s)).toBe(true);
    // first frame of the new push is a continuation of the last frame of the pull-out
    expect(Math.abs(back[0].s - c.s)).toBeLessThan(0.08);
  });

  it('eases in: the first frames of a push move little, then it speeds up (no kick on the first frame)', () => {
    const fs = frames(restCam(), IN, 12, PUSH_IN);
    const d = fs.map((c, i) => (i ? c.s - fs[i - 1].s : c.s - 1));
    expect(d[0]).toBeLessThan(d[3] / 3);
    expect(d[1]).toBeGreaterThan(d[0]);
    expect(d[2]).toBeGreaterThan(d[1]);
  });

  it('stays stable at any frame time (a dropped frame, a slow phone)', () => {
    for (const dt of [4, 16.7, 33, 50, 100]) {
      const fs = frames(restCam(), IN, Math.ceil(2000 / dt), PUSH_IN, dt);
      expect(settled(fs[fs.length - 1], IN)).toBe(true);
    }
  });

  it('a cut is the only jump: snap lands exactly, at rest', () => {
    const c = snapCam(IN);
    expect(c).toEqual({ ...IN, vx: 0, vy: 0, vs: 0, aim: IN });
    expect(settled(c, IN)).toBe(true);
  });

  it('blurs only when the picture really moves fast (a whip), never on a glide or a hold', () => {
    expect(speedBlur(0)).toBe(0);
    expect(speedBlur(600)).toBe(0);
    expect(speedBlur(6000)).toBe(2.5);
    const fast = frames(restCam(), IN, 6, { ms: 190, bounce: 0 }).pop()!;
    expect(speedBlur(camSpeed(fast, { w: 390, h: 600 }))).toBeGreaterThan(0);
    const glide = frames(restCam(), { x: -20, y: -10, s: 1.05 }, 6, GLIDE).pop()!;
    expect(speedBlur(camSpeed(glide, { w: 390, h: 600 }))).toBe(0);
  });
});

describe('the camera rig: moves layered on the frame without jumps', () => {
  it('zooms about the face, keeping it where it is on screen', () => {
    const face = { x: 210, y: 330 };
    const z = zoomAbout(IN, face, 1.05);
    expect(z.s).toBeCloseTo(IN.s * 1.05);
    expect(z.x + z.s * face.x).toBeCloseTo(IN.x + IN.s * face.x);
    expect(z.y + z.s * face.y).toBeCloseTo(IN.y + IN.s * face.y);
  });

  it('the drift starts and ends without a kick', () => {
    expect(driftK(1.06, 0, 3000)).toBe(1);
    expect(driftK(1.06, 3000, 3000)).toBeCloseTo(1.06);
    expect(driftK(1.06, 9000, 3000)).toBeCloseTo(1.06);
    const a = driftK(1.06, 30, 3000) - driftK(1.06, 0, 3000);
    const mid = driftK(1.06, 1530, 3000) - driftK(1.06, 1500, 3000);
    expect(a).toBeLessThan(mid / 10);
  });

  it('the arc swings out and back, zero at both ends (the old keyframe began 8% to the side)', () => {
    expect(arcNudge(1, 0, 400, 390)).toBe(0);
    expect(arcNudge(1, 400, 400, 390)).toBe(0);
    expect(arcNudge(-1, 200, 400, 390)).toBeCloseTo(-390 * 0.05);
    expect(Math.abs(arcNudge(1, 10, 400, 390))).toBeLessThan(2);
    expect(arcNudge(0, 200, 400, 390)).toBe(0);
  });
});
