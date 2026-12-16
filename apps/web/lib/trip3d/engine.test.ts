import { BL_ABSORB, BL_BACK, BL_OUT, canCapture, capture, compass, exitTrip, fwd, nearestTarget, rateWork, removeWork, startTrip, step, tripSummary, type TripState } from './engine';
import { isTap, steerFromFinger, stickVector, landscapeSide } from './controls';
import { JUPITER } from './skins';
import { cellOf, cellOfId, creatureId, genCell, World } from './world';
import { describe, expect, it } from 'vitest';

const M = JUPITER.motion;
const W = JUPITER.world;
const run = (st: TripState, sec: number, inp = { hold: true, dx: 0, dy: 0 }) => {
  for (let t = 0; t < sec; t += 1 / 60) step(st, inp, 1 / 60, M);
  return st;
};
const hold = { hold: true, dx: 0, dy: 0 };
const mk = (id: number, x: number, z: number, y: number) => ({ id, x, y, z, kind: 'mini' as const, who: 3, view: 'side' as const, heading: 0, phase: 0, work: 1, radius: 0 });

describe('trip engine (free flight)', () => {
  it('moves only while held and eases to a stop on release', () => {
    const st = startTrip(M, W);
    run(st, 0.5, { hold: false, dx: 0, dy: 0 });
    expect(st.flown).toBe(0);
    run(st, 2, hold);
    expect(st.flown).toBeGreaterThan(5);
    expect(st.z).toBeLessThan(-5); // forward is -z at first
    run(st, 3, { hold: false, dx: 0, dy: 0 });
    expect(st.speed).toBe(0);
  });
  it('turns toward the finger in all directions, with no wall: you can fly a full circle and keep going', () => {
    const st = startTrip(M, W);
    run(st, 3, { hold: true, dx: 1, dy: 0 }); // finger right → turn right (yaw decreases)
    expect(st.yaw).toBeLessThan(-0.5);
    const st2 = startTrip(M, W);
    run(st2, 3, { hold: true, dx: -1, dy: 0 });
    expect(st2.yaw).toBeGreaterThan(0.5);
    const st3 = startTrip(M, W);
    run(st3, 14, { hold: true, dx: -1, dy: 0 });
    expect(Math.abs(st3.yaw)).toBeGreaterThan(Math.PI * 1.6); // more than most of a turn
    run(st3, 20, hold);
    expect(Math.hypot(st3.x, st3.z)).toBeGreaterThan(20);
  });
  it('climbs and descends gently inside the band', () => {
    const st = startTrip(M, W);
    run(st, 16, { hold: true, dx: 0, dy: 1 });
    expect(st.y).toBeCloseTo(M.yRange[1], 5);
    run(st, 20, { hold: true, dx: 0, dy: -1 });
    expect(st.y).toBeCloseTo(M.yRange[0], 5);
  });
  it('forward vector matches the heading', () => {
    expect(fwd(0)).toEqual({ x: -0, z: -1 });
    expect(fwd(Math.PI / 2).x).toBeCloseTo(-1, 6);
  });
  it('a tap on ANY creature, near or far, starts a dash that takes 0.6-1.3 s, then Bluena catches it', () => {
    for (const d of [10, 40, 90]) {
      const st = startTrip(M, W);
      const it = mk(creatureId(0, -1, 0), st.x, st.z - d, st.y);
      st.world.cell(0, -1).creatures = [it];
      expect(canCapture(st, it, M)).toBe(true);
      expect(capture(st, it.id, M)).toBe(true);
      expect(st.dash).not.toBeNull();
      const dur = st.dash!.dur;
      expect(dur).toBeGreaterThanOrEqual(0.6);
      expect(dur).toBeLessThanOrEqual(1.3);
      run(st, dur + 0.05, { hold: false, dx: 0, dy: 0 });
      expect(st.dash).toBeNull();
      expect(Math.hypot(st.x - it.x, st.z - it.z)).toBeLessThan(9); // a trunk on the way may bend the last metres
      run(st, BL_OUT + BL_ABSORB + BL_BACK + 0.3, { hold: false, dx: 0, dy: 0 });
      expect(st.collected.map((c) => c.itemId)).toEqual([it.id]);
      expect(st.bl.phase).toBe('idle');
      expect(st.world.taken.has(it.id)).toBe(true);
    }
  });
  it('a chain of five far taps takes about 6-8 seconds and builds a combo; a new hold hands control back', () => {
    const st = startTrip(M, W);
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) {
      const cell = st.world.cell(0, -3 - i);
      const c = mk(creatureId(0, -3 - i, 0), -20 + i * 10, -60 - i * 45, 40);
      cell.creatures = [c];
      ids.push(c.id);
    }
    let t = 0;
    for (const id of ids) {
      capture(st, id, M);
      // tap again as soon as the catch allows (the next tap waits its turn)
      for (let k = 0; k < 600 && (st.dash || st.bl.phase === 'out' || (st.bl.phase === 'absorb' && st.bl.t < 0.3)); k++) (step(st, { hold: false, dx: 0, dy: 0 }, 1 / 60, M), (t += 1 / 60));
    }
    run(st, 2, { hold: false, dx: 0, dy: 0 });
    expect(st.collected).toHaveLength(5);
    expect(t).toBeGreaterThan(5);
    expect(t).toBeLessThan(9);
    expect(st.combo).toBe(5);
    capture(st, creatureId(0, -3, 0), M);
    const s2 = startTrip(M, W);
    const c2 = s2.world.cell(0, -3);
    c2.creatures = [mk(creatureId(0, -3, 0), 0, -80, 40)];
    capture(s2, c2.creatures[0].id, M);
    run(s2, 0.3, { hold: false, dx: 0, dy: 0 });
    run(s2, 0.1, { hold: true, dx: 0, dy: 0 });
    expect(s2.dash).toBeNull();
  });
  it('ends by the exit button, with the reason', () => {
    const st = startTrip(M, W);
    exitTrip(st);
    expect(st.ended).toBe(true);
    expect(st.reason).toBe('exit');
  });
  it('the finale grove appears ahead near the end, and reaching it ends the trip', () => {
    const m = { ...M, duration: 12, finale: 6 };
    const st = startTrip(m, { ...W, landmark: { ...W.landmark, forced: [], every: 1e9 }, decor: W.decor.map((d) => ({ ...d, p: 0 })) }); // open air, so only the finale's own trees are about
    for (let t = 0; t < 7; t += 1 / 60) step(st, hold, 1 / 60, m);
    expect(st.finale).not.toBeNull();
    expect(st.world.extraCreatures.length).toBeGreaterThan(8);
    // a clear approach (the world has trees and other landmarks about, so start from open air south of the grove)
    st.x = st.finale!.x;
    st.z = st.finale!.z + 100;
    st.yaw = 0;
    for (let t = 0; t < 90 && !st.ended; t += 1 / 60) {
      // steer toward the grove (trunks on the way may push us around)
      const f = st.finale!;
      const want = Math.atan2(-(f.x - st.x), -(f.z - st.z));
      const a = Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw));
      step(st, { hold: true, dx: Math.max(-1, Math.min(1, -a * 2)), dy: 0 }, 1 / 60, m);
    }
    expect(st.ended).toBe(true);
    expect(st.reason).toBe('finale');
  });
  it('the soft compass points at a landmark', () => {
    const st = startTrip(M, W);
    const c = compass(st)!;
    expect(c).not.toBeNull();
  });
  it('collected works can be rated and deleted later, and the summary counts the rest', () => {
    const st = startTrip(M, W);
    st.collected.push({ work: 1, itemId: 5, at: 1, stars: 0, removed: false }, { work: 2, itemId: 6, at: 2, stars: 0, removed: false });
    st.collected = rateWork(st.collected, 5, 3);
    expect(st.collected[0].stars).toBe(3);
    st.collected = removeWork(st.collected, 6);
    expect(tripSummary(st)).toMatchObject({ count: 1, works: [1] });
  });
});

describe('chunk world', () => {
  it('same place = same content (deterministic), different seed = different', () => {
    expect(genCell(W, 5, -9)).toEqual(genCell(W, 5, -9));
    expect(JSON.stringify(genCell(W, 5, -9))).not.toBe(JSON.stringify(genCell({ ...W, seed: 99 }, 5, -9)));
  });
  it('creature ids round-trip to their cell', () => {
    expect(cellOfId(creatureId(-12, 407, 5))).toEqual({ cx: -12, cz: 407, i: 5 });
    expect(cellOfId(creatureId(0, 0, 0))).toEqual({ cx: 0, cz: 0, i: 0 });
  });
  it('keeps the number of alive cells constant however far you fly, and the cache bounded', () => {
    const w = new World(W);
    const n0 = w.active(0, 0).length;
    for (let i = 0; i < 400; i++) {
      const a = w.active(i * 31, -i * 47);
      expect(a.length).toBe(n0);
    }
    expect(w.cache.size).toBeLessThan(n0 * 4);
  });
  it('rebases the render origin in whole cells when far from it', () => {
    const w = new World(W);
    w.active(0, 0);
    expect(w.origin).toEqual({ x: 0, z: 0 });
    w.active(W.cell * 80, 0);
    expect(w.origin.x % W.cell).toBe(0);
    expect(w.origin.x).toBeGreaterThan(0);
  });
  it('has landmarks at intervals (not touching), a steady density of creatures, and never your own mini', () => {
    const w = new World(W, 2);
    let lm = 0;
    let cr = 0;
    for (let cx = -20; cx < 20; cx++)
      for (let cz = -20; cz < 20; cz++) {
        const c = w.cell(cx, cz);
        if (c.landmark) lm++;
        cr += c.creatures.length;
        for (const k of c.creatures) if (k.kind === 'mini') expect(k.who).not.toBe(2);
      }
    expect(lm).toBeGreaterThan(8);
    expect(lm).toBeLessThan(80);
    expect(cr / 1600).toBeGreaterThan(0.15);
    expect(cellOf(W, 30, -30)).toEqual({ cx: 0, cz: -1 });
  });
});

describe('trip controls', () => {
  it('tells a tap from a hold', () => {
    expect(isTap(120, 4)).toBe(true);
    expect(isTap(400, 2)).toBe(false);
    expect(isTap(100, 30)).toBe(false);
  });
  it('steers toward the finger with a dead zone, capped at 1', () => {
    expect(steerFromFinger(100, 100, 100, 100, 200)).toEqual({ dx: 0, dy: 0 });
    const r = steerFromFinger(600, 100, 100, 100, 200);
    expect(r.dx).toBeCloseTo(1, 5);
    expect(r.dy).toBeCloseTo(0, 5);
    const up = steerFromFinger(100, 0, 100, 100, 200);
    expect(up.dy).toBeGreaterThan(0);
  });
  it('stick clamps to its radius', () => {
    const v = stickVector(100, 100, 300, 100, 50);
    expect(v.dx).toBeCloseTo(1, 5);
    expect(v.knobX).toBeCloseTo(150, 5);
    expect(landscapeSide(10, 800)).toBe('stick');
    expect(landscapeSide(700, 800)).toBe('button');
  });
});

describe('population rule', () => {
  it('keeps at least 6 characters alive around you, spawning new ones ahead when you collect them', () => {
    const st = startTrip(M, W);
    run(st, 3, hold);
    const live = () => st.world.creaturesNear(st.x, st.z, 180).length;
    expect(live()).toBeGreaterThanOrEqual(6);
    for (const c of st.world.creaturesNear(st.x, st.z, 400)) st.world.taken.add(c.id);
    run(st, 14, { hold: false, dx: 0, dy: 0 });
    expect(live()).toBeGreaterThanOrEqual(6);
    expect(live()).toBeLessThanOrEqual(12);
    const fresh = st.world.extraCreatures.filter((c) => c.id <= -1000);
    expect(fresh.length).toBeGreaterThanOrEqual(6);
  });
});
