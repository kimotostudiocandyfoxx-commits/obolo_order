import { describe, expect, it } from 'vitest';
import { ALL_PLATES } from '../config';
import { WING, createWings, flapAngle, flightPose, setWings, stepWings, wheelSpinScale, wheelTuck, wingShape } from './wings';
import { CLIFF, LANDING, RAMP, RAMPS, TAKEOFF, clampToCliff, landingAt, nearestRamp, onRampMouth, rampWorld, rampY, takeoffAt } from './takeoff';
import { initialExplore, placeOf, reduceExplore, sceneOf, PLACE_TTL_MS, type ExploreEvent, type ExploreMode, type CourseRef } from './flow';

describe('wings: the fold curve (u 0..1)', () => {
  it('u = 0 is absent (hidden, zero cost), u = 1 is fully open at 35 degrees above horizontal', () => {
    expect(wingShape(0).visible).toBe(false); const f = wingShape(1); expect(f.visible).toBe(true); expect(f.open).toBeCloseTo(1, 6); expect(f.lift).toBeCloseTo((35 * Math.PI) / 180, 6); expect(f.bulge).toBe(0); expect(f.bud).toBe(1);
  });
  it('the sprout: a bud first (0 -> 0.3) with a body bulge <= 6 %, then the unroll with an overshoot of at most 8 % that settles', () => {
    let peak = 0, bulge = 0; for (let u = 0; u <= 1.0001; u += 0.005) { const s = wingShape(u); peak = Math.max(peak, s.open); bulge = Math.max(bulge, s.bulge); }
    expect(peak).toBeLessThanOrEqual(1 + WING.overshoot + 1e-9); expect(bulge).toBeLessThanOrEqual(WING.bulge + 1e-9); expect(bulge).toBeGreaterThan(0.03);
    expect(wingShape(0.15).open).toBe(0); expect(wingShape(0.15).bud).toBeGreaterThan(0.3); expect(wingShape(0.65).open).toBeGreaterThan(0.2);
  });
  it('monotonic up to the overshoot: the unroll never goes backwards while growing, the fold reverses it', () => {
    let prev = -1; for (let u = 0.3; u <= 0.9; u += 0.01) { const o = wingShape(u).open; expect(o).toBeGreaterThanOrEqual(prev - 1e-9); prev = o; }
  });
  it('timing: sprout takes 0.9 s, fold-back 0.8 s, the reduced path 0.4 s', () => {
    const w = createWings(false); setWings(w, true); let t = 0; while (w.u < 1 && t < 5) { stepWings(w, 0.01); t += 0.01; } expect(t).toBeGreaterThan(0.88); expect(t).toBeLessThan(0.93);
    setWings(w, false); t = 0; while (w.u > 0 && t < 5) { stepWings(w, 0.01); t += 0.01; } expect(t).toBeGreaterThan(0.78); expect(t).toBeLessThan(0.83);
    const r = createWings(false); setWings(r, true); t = 0; while (r.u < 1 && t < 5) { stepWings(r, 0.01, true); t += 0.01; } expect(t).toBeLessThan(0.45);
  });
  it('reduced motion: a fade (alpha follows u), no bulge, no bud, no flap', () => {
    const s = wingShape(0.5, true); expect(s.alpha).toBeGreaterThan(0.3); expect(s.alpha).toBeLessThan(1); expect(s.bulge).toBe(0); expect(s.bud).toBe(0); expect(flapAngle(1.3, 1, 1, true)).toBe(0);
  });
  it('flap: +-14 degrees at 0.8 Hz when flying hard, +-4 in a glide, none until open', () => {
    let hi = 0, lo = 0; for (let t = 0; t < 3; t += 0.01) { hi = Math.max(hi, Math.abs(flapAngle(t, 1, 1))); lo = Math.max(lo, Math.abs(flapAngle(t, 1, 0))); }
    expect(hi).toBeCloseTo((14 * Math.PI) / 180, 2); expect(lo).toBeCloseTo((4 * Math.PI) / 180, 2); expect(flapAngle(0.3, 0.5, 1)).toBe(0); expect(Math.abs(flapAngle(0.3125, 1, 1))).toBeGreaterThan(0.2); // 0.8 Hz: the peak is at t = 1 / 3.2
  });
  it('flight pose: pitch <= 8 degrees, bank <= 10 degrees; wheels spin at 20 % and tuck 6 degrees when winged', () => {
    const d = Math.PI / 180; expect(flightPose(5, 5).pitch).toBeCloseTo(8 * d, 6); expect(flightPose(-5, -5).bank).toBeCloseTo(-10 * d, 6); expect(wheelSpinScale(1)).toBeCloseTo(0.2, 6); expect(wheelSpinScale(0)).toBe(1); expect(wheelTuck(1)).toBeCloseTo(6 * d, 6);
  });
});

describe('take-off ramps and cutscenes', () => {
  it('three permanent ramps (centre / left / right) on the far side, jutting out of the cliff, outside every record rim and the plinths', () => {
    expect(RAMPS.map((r) => r.id).sort()).toEqual(['centre', 'left', 'right']);
    for (const r of RAMPS) { expect(r.at.z).toBeLessThan(-60); for (let l = -12; l <= RAMP.length; l += 4) for (const lat of [-RAMP.width / 2, 0, RAMP.width / 2]) { const w = rampWorld(r, l, lat); for (const p of ALL_PLATES) expect(Math.hypot(w.x - p.cx, w.z - p.cz)).toBeGreaterThan(p.R + 6); } }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(RAMPS[i].at.x - RAMPS[j].at.x, RAMPS[i].at.z - RAMPS[j].at.z)).toBeGreaterThan(RAMP.width * 3);
    for (const r of RAMPS) expect(Math.hypot(r.at.x, r.at.z) + RAMP.flat).toBeCloseTo(CLIFF.edge - 2 + 0, 0); // the arch stands on the flat, the rise starts at the cliff edge
  });
  it('the ramp surface is flat, then rises smoothly to RAMP.rise at its end', () => { expect(rampY(0)).toBe(0); expect(rampY(RAMP.flat)).toBe(0); expect(rampY(RAMP.length)).toBeCloseTo(RAMP.rise, 6); let p = 0; for (let l = 0; l <= RAMP.length; l += 0.5) { const y = rampY(l); expect(y).toBeGreaterThanOrEqual(p - 1e-9); p = y; } });
  it('nearestRamp picks the ramp closest to the trike; the cliff stops the trike softly (radius held at the stop), open only on a ramp mouth', () => {
    expect(nearestRamp(-60, -60).id).toBe('left'); expect(nearestRamp(0, -50).id).toBe('centre'); expect(nearestRamp(60, -60).id).toBe('right'); expect(nearestRamp(0, -10).id).toBe('centre');
    const k = clampToCliff(0, 150); expect(k.hit).toBe(true); expect(Math.hypot(k.x, k.z)).toBeCloseTo(CLIFF.stop, 6); expect(clampToCliff(10, 10).hit).toBe(false);
    const r = RAMPS[1]; const m = rampWorld(r, 12); expect(onRampMouth(r, m.x, m.z)).toBe(true); expect(clampToCliff(m.x, m.z).hit).toBe(false); const off = rampWorld(r, 12, 9); expect(onRampMouth(r, off.x, off.z)).toBe(false);
  });
  it('take-off: continuous motion (no jumps), wings sprout while on the flat, it leaves the ramp end, climbs, the veil closes at the end, done = true', () => {
    let prev = takeoffAt(0), maxStep = 0; expect(prev.u).toBe(0); for (let t = 0.01; t <= TAKEOFF.secs + 0.01; t += 0.01) { const p = takeoffAt(t); maxStep = Math.max(maxStep, Math.hypot(p.l - prev.l, p.y - prev.y)); expect(p.l).toBeGreaterThanOrEqual(prev.l - 1e-9); prev = p; }
    expect(maxStep).toBeLessThan(0.45); const sprout = takeoffAt(TAKEOFF.sproutAt + 0.95); expect(sprout.u).toBeCloseTo(1, 6); expect(sprout.l).toBeLessThan(RAMP.length); expect(takeoffAt(TAKEOFF.leaveAt - 0.05).y).toBeLessThan(RAMP.rise + 0.5);
    const end = takeoffAt(TAKEOFF.secs); expect(end.done).toBe(true); expect(end.veil).toBeCloseTo(1, 6); expect(end.y).toBeGreaterThan(10); expect(takeoffAt(0.5).veil).toBe(0);
  });
  it('take-off reduced: wings fade in over 0.4 s (no sprout), the veil is a plain cut at the end', () => { expect(takeoffAt(TAKEOFF.sproutAt + 0.5, true).u).toBe(1); expect(takeoffAt(TAKEOFF.sproutAt + 0.2, true).u).toBeCloseTo(0.5, 2); expect(takeoffAt(TAKEOFF.secs, true).veil).toBe(1); });
  it('landing: starts veiled and in the air, touches the ramp, folds the wings, rolls to a stop on the flat; continuous', () => {
    const s = landingAt(0); expect(s.u).toBe(1); expect(s.y).toBeGreaterThan(8); expect(s.veil).toBe(1); let prev = s, maxStep = 0; for (let t = 0.01; t <= LANDING.secs + 0.01; t += 0.01) { const p = landingAt(t); maxStep = Math.max(maxStep, Math.hypot(p.l - prev.l, p.y - prev.y)); prev = p; }
    expect(maxStep).toBeLessThan(0.6); const e = landingAt(LANDING.secs); expect(e.done).toBe(true); expect(e.u).toBe(0); expect(e.y).toBeCloseTo(rampY(e.l), 6); expect(e.l).toBeCloseTo(LANDING.stopL, 1); expect(e.speed).toBeLessThan(1); expect(landingAt(LANDING.foldAt - 0.1).u).toBe(1);
  });
});

describe('explore flow reducer', () => {
  const ref: CourseRef = { kind: 'genre', genre: 'food', variant: 1, id: 'c1' }; const fr: CourseRef = { kind: 'host', host: 'u1', id: 'h1' };
  const run = (...es: ExploreEvent[]) => es.reduce(reduceExplore, initialExplore());
  it('the main loop: HOME -> TAKEOFF -> SKY -> DESCEND -> COURSE -> SKY -> LAND_HOME -> HOME', () => {
    expect(run({ t: 'leaveHome' }).mode).toBe('TAKEOFF'); expect(run({ t: 'leaveHome' }, { t: 'takeoffDone' }).mode).toBe('SKY');
    const d = run({ t: 'leaveHome' }, { t: 'takeoffDone' }, { t: 'descend', course: ref }); expect(d.mode).toBe('DESCEND'); expect(d.course).toEqual(ref);
    const c = reduceExplore(d, { t: 'descendDone' }); expect(c.mode).toBe('COURSE'); const s = reduceExplore(c, { t: 'leaveCourse' }); expect(s.mode).toBe('SKY'); expect(s.skyAt).toBe('c1');
    const l = reduceExplore(s, { t: 'home' }); expect(l.mode).toBe('LAND_HOME'); expect(reduceExplore(l, { t: 'landDone' })).toEqual(initialExplore());
  });
  it('a friend visit goes TAKEOFF -> COURSE directly (no sky stop) and leaving it goes to the sky', () => {
    const c = run({ t: 'visit', course: fr }, { t: 'takeoffDone' }); expect(c.mode).toBe('COURSE'); expect(c.course).toEqual(fr); expect(c.visit).toBeNull(); expect(reduceExplore(c, { t: 'leaveCourse' }).mode).toBe('SKY');
  });
  it('back from the sky, a descent or a course goes straight home; unknown / out-of-order events are ignored', () => {
    for (const es of [[{ t: 'leaveHome' }, { t: 'takeoffDone' }], [{ t: 'leaveHome' }, { t: 'takeoffDone' }, { t: 'descend', course: ref }], [{ t: 'leaveHome' }, { t: 'takeoffDone' }, { t: 'descend', course: ref }, { t: 'descendDone' }]] as ExploreEvent[][]) expect(reduceExplore(run(...es), { t: 'back' }).mode).toBe('LAND_HOME');
    const h = initialExplore(); for (const e of [{ t: 'takeoffDone' }, { t: 'descendDone' }, { t: 'leaveCourse' }, { t: 'home' }, { t: 'landDone' }, { t: 'back' }, { t: 'descend', course: ref }] as ExploreEvent[]) expect(reduceExplore(h, e)).toBe(h);
    expect(reduceExplore(h, { t: 'nope' } as unknown as ExploreEvent)).toBe(h); const s = run({ t: 'leaveHome' }); expect(reduceExplore(s, { t: 'leaveHome' })).toBe(s);
  });
  it('only one 3D scene at a time: every mode maps to exactly one scene', () => {
    const m: [ExploreMode, string][] = [['HOME', 'home'], ['TAKEOFF', 'home'], ['LAND_HOME', 'home'], ['SKY', 'sky'], ['DESCEND', 'sky'], ['COURSE', 'course']]; for (const [a, b] of m) expect(sceneOf(a)).toBe(b);
  });
  it('place saving: validated, 30 min TTL, clamped', () => {
    const now = 1_000_000_000; expect(placeOf({ mode: 'sky', at: 'c1', x: 5, z: -3, savedAt: now - 1000 }, now)).toMatchObject({ mode: 'sky', at: 'c1', x: 5, z: -3 }); expect(placeOf({ mode: 'sky', savedAt: now - PLACE_TTL_MS - 1 }, now)).toBeNull();
    expect(placeOf({ mode: 'home', savedAt: now }, now)).toBeNull(); expect(placeOf(null, now)).toBeNull(); expect(placeOf({ mode: 'course', x: NaN, z: 1e12, at: 'x'.repeat(200), savedAt: now }, now)).toMatchObject({ x: 0, z: 1e6, at: null }); expect(placeOf({ mode: 'sky', savedAt: now + 3e6 }, now)).toBeNull();
  });
});

import { rampForSkyX } from './takeoff';
describe('landing ramp choice', () => { it('left of the launch point lands on the left ramp, right on the right, the middle on the centre', () => { expect(rampForSkyX(-200)).toBe('left'); expect(rampForSkyX(-41)).toBe('left'); expect(rampForSkyX(0)).toBe('centre'); expect(rampForSkyX(39)).toBe('centre'); expect(rampForSkyX(300)).toBe('right'); }); });
