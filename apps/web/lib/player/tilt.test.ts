import { describe, expect, it } from 'vitest';
import { CALIBRATE_S, TiltSteer, screenTilt } from './tilt';

const RAD = Math.PI / 180;

/**
 * Euler (beta, gamma) the W3C way for a device whose gravity in its own frame is the unit vector g, inverting
 * g = [cosβ·sinγ, −sinβ, −cosβ·cosγ]. iOS reports beta past 90 when the top leans back beyond vertical (gz > 0).
 */
function euler([x, y, z]: [number, number, number]): [number, number] {
  let b = Math.asin(Math.max(-1, Math.min(1, -y))) / RAD;
  if (z > 0) b = 180 - b;
  const cb = Math.cos(b * RAD);
  const gamma = Math.abs(cb) < 1e-9 ? 0 : Math.atan2(x / cb, -z / cb) / RAD;
  return [b, gamma];
}

/**
 * A physical hold: tipped `pitch` degrees back from flat (90 = upright facing you), then turned `turn` degrees like a
 * wheel (right = clockwise as you look at it), with the screen at `angle`.
 */
function hold(pitch: number, turn: number, angle = 0): [number, number] {
  const p = pitch * RAD;
  const t = turn * RAD;
  // gravity in the SCREEN frame (x right, y up, z out): pitched then turned about the screen normal
  const [x, y, z] = [Math.sin(t) * Math.sin(p), -Math.cos(t) * Math.sin(p), -Math.cos(p)];
  const a = (((angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  // screen → device (inverse of the screen-right/up mapping in tilt.ts)
  const dev: [number, number, number] = a === 0 ? [x, y, z] : a === 90 ? [y, -x, z] : a === 180 ? [-x, -y, z] : [-y, x, z];
  return euler(dev);
}

/** feed a steady hold for `secs` at 60 Hz */
function run(s: TiltSteer, t0: number, secs: number, h: [number, number], angle: number) {
  let t = t0;
  for (; t < t0 + secs; t += 1 / 60) s.feed(t, h[0], h[1], angle);
  return t;
}

describe('client 2026-12-07 (iPad 「ずっと左に寄る」): gravity-based tilt, no lock-up near an upright hold', () => {
  it('a wheel turn reads smoothly flat, tipped, upright and past upright — never a jump', () => {
    for (const pitch of [10, 45, 75, 88, 90, 95, 110]) {
      const [b, g] = hold(pitch, 12);
      const want = Math.asin(Math.sin(12 * RAD) * Math.sin(pitch * RAD)) / RAD;
      expect(screenTilt(b, g, 0)).toBeCloseTo(want, 1);
    }
  });

  for (const angle of [0, 90, 180, 270]) {
    it(`screen angle ${angle}: a right turn steers right and a left turn left (iPad upright-ish, iPhone tipped)`, () => {
      for (const pitch of [85, 60, 35]) {
        const s = new TiltSteer();
        let t = run(s, 0, CALIBRATE_S + 0.1, hold(pitch, 0, angle), angle);
        expect(s.calibrated).toBe(true);
        t = run(s, t, 0.4, hold(pitch, 24, angle), angle);
        expect(s.value).toBeGreaterThan(0.4);
        run(s, t, 0.4, hold(pitch, -24, angle), angle);
        expect(s.value).toBeLessThan(-0.4);
      }
    });
  }

  it('the hold at the start is the neutral: a constant offset does not steer, and nothing steers before calibrating', () => {
    const s = new TiltSteer();
    s.feed(0, ...hold(80, 25), 0);
    expect(s.value).toBe(0);
    run(s, 0, 3, hold(80, 25), 0);
    expect(Math.abs(s.value)).toBeLessThan(0.02);
  });

  it('a hand that slips and stays there never steers for ever: the neutral follows within seconds', () => {
    const s = new TiltSteer();
    let t = run(s, 0, 1, hold(70, 0), 0);
    const slipped = hold(70, -12);
    t = run(s, t, 0.8, slipped, 0);
    expect(s.value).toBeLessThan(-0.1);
    run(s, t, 25, slipped, 0);
    expect(Math.abs(s.value)).toBeLessThan(0.05);
  });

  it('a rotation recalibrates (no jump); 「まっすぐにする」 recalibrates; 左右反対 flips', () => {
    const s = new TiltSteer();
    let t = run(s, 0, 1, hold(60, 0), 0);
    t = run(s, t, 0.6, hold(60, 15, 90), 90);
    expect(Math.abs(s.value)).toBeLessThan(0.02);
    s.recalibrate();
    expect(s.calibrated).toBe(false);
    t = run(s, t, 0.6, hold(60, 15, 90), 90);
    expect(Math.abs(s.value)).toBeLessThan(0.02);
    s.invert = true;
    run(s, t, 0.4, hold(60, 45, 90), 90);
    expect(s.value).toBeLessThan(-0.4);
  });

  it('ignores missing readings', () => {
    const s = new TiltSteer();
    expect(s.feed(0, null, 3, 0)).toBe(0);
    expect(s.feed(0.1, 10, undefined, 0)).toBe(0);
  });
});

describe('client 2026-12-07 (Jupiter ショータイム A): the pitch axis — the top edge tipped down flies up', () => {
  it('every way the phone is held, upright or flat', () => {
    for (const a of [0, 90, 180, 270]) {
      for (const base of [20, 60, 85]) {
        const s = new TiltSteer('pitch');
        const t = run(s, 0, 0.6, hold(base, 0, a), a);
        run(s, t, 0.5, hold(base - 18, 0, a), a);
        expect(s.value, `angle ${a} base ${base} down`).toBeGreaterThan(0.3);
        const s2 = new TiltSteer('pitch');
        const t2 = run(s2, 0, 0.6, hold(base, 0, a), a);
        run(s2, t2, 0.5, hold(base + 18, 0, a), a);
        expect(s2.value, `angle ${a} base ${base} back`).toBeLessThan(-0.3);
      }
    }
  });
  it('a turn like a wheel moves the roll, not the pitch', () => {
    const s = new TiltSteer('pitch');
    const t = run(s, 0, 0.6, hold(60, 0), 0);
    run(s, t, 0.5, hold(60, 15), 0);
    expect(Math.abs(s.value)).toBeLessThan(0.15);
  });
});
