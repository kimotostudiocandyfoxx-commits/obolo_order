import { describe, expect, it } from 'vitest';
import { ROCKET_PLACES, enterGeo, enterStep } from './rocket';
import { ARR, ARRIVE_KEY, ARRIVE_MAX_AGE_MS, ARR_PUFFS, DESCENT_TOTAL, TOUCH_AT, arrivalArm, arrivalBusy, arrivalHeroHidden, arrivalStart, arrivalStep, arrivalTake, arrivalWanted, descentSample, puffsDue } from './arrival';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };
const run = (reduced: boolean, idleAfter: number, dt = 1 / 30) => {
  let s = arrivalStart(reduced), t = 0; const log: { t: number; e: string }[] = [];
  for (let i = 0; i < 4000 && s.phase !== 'done'; i++) {
    t += dt; const r = arrivalStep(s, dt, { entranceIdle: t > idleAfter }); s = r.s; for (const e of r.ev) log.push({ t, e });
  }
  return { s, log, t };
};

describe('arrival state machine', () => {
  it('runs descend -> touch -> out -> give -> done in order, once each', () => {
    const { s, log } = run(false, 14);
    expect(s.phase).toBe('done');
    expect(log.map((l) => l.e)).toEqual(['touch', 'out', 'give', 'done']);
    expect(log[0].t).toBeCloseTo(TOUCH_AT, 1);
    expect(log[1].t).toBeCloseTo(DESCENT_TOTAL, 1);
    expect(log[2].t).toBeGreaterThan(14 - 0.1);
    expect(log[3].t - log[2].t).toBeCloseTo(ARR.GIVE, 1);
  });
  it('reduced motion skips the descent: out at once, no touch event', () => {
    const { log } = run(true, 3);
    expect(log.map((l) => l.e)).toEqual(['out', 'give', 'done']);
    expect(log[0].t).toBeLessThan(0.1);
  });
  it('does not give the hero before the entrance machine is idle, but never gets stuck', () => {
    const early = run(false, 1);
    // idle already true when `out` starts: still waits the 0.2 s guard
    const o = early.log.find((l) => l.e === 'out')!, g = early.log.find((l) => l.e === 'give')!;
    expect(g.t - o.t).toBeGreaterThanOrEqual(0.2 - 1e-6);
    const stuck = run(false, 1e9);
    const o2 = stuck.log.find((l) => l.e === 'out')!, g2 = stuck.log.find((l) => l.e === 'give')!;
    expect(g2.t - o2.t).toBeCloseTo(ARR.OUT_MAX, 0);
  });
  it('is the same at any frame rate (15, 30, 60 fps)', () => {
    const a = run(false, 12, 1 / 15), b = run(false, 12, 1 / 60);
    for (let i = 0; i < 4; i++) expect(Math.abs(a.log[i].t - b.log[i].t)).toBeLessThan(0.1);
  });
  it('busy / hero hidden until the hand-off', () => {
    expect(arrivalBusy(null)).toBe(false);
    expect(arrivalBusy({ phase: 'descend', t: 0 })).toBe(true);
    expect(arrivalBusy({ phase: 'give', t: 0 })).toBe(true);
    expect(arrivalBusy({ phase: 'done', t: 0 })).toBe(false);
    expect(arrivalHeroHidden({ phase: 'out', t: 0 })).toBe(true);
    expect(arrivalHeroHidden({ phase: 'give', t: 0 })).toBe(false);
  });
});

describe('descent pose', () => {
  it('starts high, comes down monotonically and ends exactly on the pad', () => {
    let prev = Infinity;
    for (let t = 0; t <= DESCENT_TOTAL + 0.5; t += 0.05) { const d = descentSample(t); expect(d.u).toBeLessThanOrEqual(prev + 1e-9); prev = d.u; }
    expect(descentSample(0).u).toBeCloseTo(ARR.U0, 6);
    expect(descentSample(TOUCH_AT).u).toBeCloseTo(0, 6);
    expect(descentSample(DESCENT_TOTAL + 3).u).toBe(0);
  });
  it('lands softly: the speed is near 0 at touchdown (slows all the way)', () => {
    const e = 1 / 60, v = (t: number) => (descentSample(t).u - descentSample(t + e).u) / e;
    expect(v(TOUCH_AT - 0.2)).toBeLessThan(v(ARR.HOLD + 0.2) * 0.25);
    expect(v(TOUCH_AT - 0.05)).toBeLessThan(0.08);
  });
  it('flame burns while it falls and is out after touchdown; the camera pull and follow settle to 0', () => {
    expect(descentSample(ARR.HOLD + 2).flame).toBeGreaterThan(0.7);
    expect(descentSample(TOUCH_AT + 0.01).flame).toBe(0);
    expect(descentSample(0).pull).toBe(1);
    expect(descentSample(TOUCH_AT - 0.001).pull).toBeLessThan(0.01);
    expect(descentSample(TOUCH_AT - 0.001).follow).toBeLessThan(0.05);
    expect(descentSample(DESCENT_TOTAL).squash).toBeCloseTo(0, 2);
  });
  it('squash is continuous through touchdown (no pop)', () => {
    const a = descentSample(TOUCH_AT - 1e-3).squash, b = descentSample(TOUCH_AT + 1e-3).squash;
    expect(Math.abs(a - b)).toBeLessThan(0.2);
  });
  it('puffs: touchdown and two after, each once', () => {
    const got: number[] = [];
    for (let t = 0; t < DESCENT_TOTAL; t += 1 / 30) got.push(...puffsDue(t, t + 1 / 30));
    expect(got).toEqual([0, 1, 2]);
    expect(ARR_PUFFS[0]).toBe(TOUCH_AT);
  });
});

describe('the hand-off flag', () => {
  it('is read once', () => {
    const s = mem(); arrivalArm(s, 'earth', 1000);
    expect(arrivalTake(s, 2000)).toEqual({ from: 'earth', at: 1000 });
    expect(arrivalTake(s, 2000)).toBeNull();
  });
  it('a stale or malformed flag is ignored (and removed)', () => {
    const s = mem(); arrivalArm(s, 'earth', 1000);
    expect(arrivalTake(s, 1000 + ARRIVE_MAX_AGE_MS + 1)).toBeNull();
    s.setItem(ARRIVE_KEY, '{nope'); expect(arrivalTake(s, 1)).toBeNull();
    s.setItem(ARRIVE_KEY, JSON.stringify({ from: 3, at: 'x' })); expect(arrivalTake(s, 1)).toBeNull();
    expect(s.m.size).toBe(0);
  });
  it('a throwing storage never breaks the Moon', () => {
    const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(() => arrivalArm(bad, 'earth')).not.toThrow();
    expect(arrivalTake(bad)).toBeNull();
  });
  it('?arrival= : 1 forces, 0 forbids, absent follows the flag', () => {
    const f = { from: 'earth', at: 1 };
    expect(arrivalWanted('1', null)).toBe(true);
    expect(arrivalWanted('0', f)).toBe(false);
    expect(arrivalWanted(null, f)).toBe(true);
    expect(arrivalWanted(null, null)).toBe(false);
  });
});

describe('the entrance machine at any frame rate (the door must open whatever dt is)', () => {
  for (const dt of [1 / 60, 1 / 30, 1 / 20, 1 / 12, 0.1]) {
    it(`openingOut commands the door open at dt=${dt.toFixed(3)} and the walk-out follows`, () => {
      const g = enterGeo(ROCKET_PLACES.phone, 0.3, 0.3);
      let s = { stage: 'openingOut' as const, t: 0 } as ReturnType<typeof enterStep>['s'], door = 0, asked = false;
      for (let i = 0; i < 400 && s.stage !== 'goOut'; i++) {
        const r = enterStep(s, dt, g.inside, g, door); s = r.s;
        if (r.door === 'open') asked = true;
        door = asked ? Math.min(1, door + dt / 0.75) : door; // a door that obeys the command
      }
      expect(asked).toBe(true);
      expect(s.stage).toBe('goOut');
    });
  }
});
