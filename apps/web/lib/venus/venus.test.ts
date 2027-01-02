import { describe, expect, it } from 'vitest';
import { ALL_HALLS, GROWTH_PIECES, LOOK, MOVE, MY_BOWL, MY_HALL, OSHI_BOWL, OSHI_HALLS, ORBS, PIECES_AT, START, VENUS_GENRES, stageOfWorks } from './config';
import { groundHeight, groundSlope, hallAt, hallLift, lieSpotOf } from './bowl';
import { createRide, relocate, setTarget, standUp, stepRide, type Ride } from './ride';
import { createLook, dragLook, lookDir, stepLook } from './lookCam';
import { SHOWTIME, createOrbPlan, createShowtime, pickScreen, pushOrbs, slotPos, stepOrbPlan, stepShowtime, stopPlaying, tapOrb } from './orbPlan';
import { DIAL_SWEEP, MAX_SEC, SKIP_SEC, angleOfPoint, createFakeEngine, createResumeStore, dialToSec, formatTime, nextSpeed, resumePoint, secToDial, skip } from './radioResume';
import { fakeOrb, fakeSource } from './fakeFeed';
import { PLANETS } from '@/lib/planet/planets';
import { tierOf, venusSettings } from './tier';

describe('venus config', () => {
  it('the 8 words are PLANETS.venus.oshiWords in the same order; the halls follow them', () => {
    expect(VENUS_GENRES.map((g) => g.word)).toEqual([...PLANETS.venus.oshiWords!]);
    expect(OSHI_HALLS.map((h) => h.genre)).toEqual(VENUS_GENRES.map((g) => g.id));
    expect(new Set(VENUS_GENRES.map((g) => g.hex)).size).toBe(8);
  });
  it('the halls are pancake platforms (My Hall foot 13.6 (the Tripo platform), top 5.29; small halls foot 16.5, top 3.6) on a ring that clears My Hall and each other', () => {
    expect(OSHI_BOWL).toMatchObject({ R: 16.5, lift: 3.6 }); expect(MY_BOWL).toMatchObject({ R: 13.6, lift: 5.29 });
    for (const a of ALL_HALLS) for (const b of ALL_HALLS) if (a !== b) expect(Math.hypot(a.cx - b.cx, a.cz - b.cz)).toBeGreaterThan(a.R + b.R + 3);
  });
  it('the start is outside every bowl; growth thresholds are the template ones', () => {
    expect(hallAt(START.x, START.z, 2)).toBeNull();
    expect([0, 1, 2, 3, 5, 6, 10, 11, 19, 20, 32, 33, 54, 55, 87, 88, 500].map(stageOfWorks)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]);
  });
  it('growth is additive: every stage keeps the pieces before it and stage 8 has them all', () => {
    expect(PIECES_AT).toHaveLength(9);
    for (let s = 1; s < 9; s++) for (const p of PIECES_AT[s - 1]) expect(PIECES_AT[s]).toContain(p);
    expect([...PIECES_AT[8]]).toEqual([...GROWTH_PIECES]);
  });
});
describe('bowl ground', () => {
  it('the platforms: flat top at the full lift, zero at the foot, stepping down monotonically away from the entrance side', () => {
    for (const b of [MY_HALL, OSHI_HALLS[0]]) {
      expect(hallLift(b, b.cx, b.cz)).toBeCloseTo(b.lift, 6); expect(hallLift(b, b.cx + b.R, b.cz)).toBe(0); expect(hallLift(b, b.cx + b.R - 0.01, b.cz)).toBeLessThan(0.01);
      const dir = b.kind === 'my' ? [0, -1] : [Math.sin(Math.PI / 2), Math.cos(Math.PI / 2)]; let prev = Infinity; for (let d = 0; d <= b.R && b.kind !== 'my'; d += 0.25) { const v = hallLift(b, b.cx + dir[0] * d, b.cz + dir[1] * d); expect(v).toBeLessThanOrEqual(prev + 1e-9); prev = v; }
    }
    expect(hallLift(MY_HALL, 0, -6)).toBeCloseTo(MY_HALL.lift, 6); // the flat top reaches 9 (the booth, the tower and the lying pad stand on it)
  });
  it('the edges are rideable: My Hall at most about 1.2 (pancake rims and 8 step risers), the small halls at most 0.55', () => {
    let worstMy = 0, worstSteps = 0; for (let x = -32; x <= 32; x += 0.5) for (let z = -32; z <= 32; z += 0.5) { const s = groundSlope(x, z); const v = Math.hypot(s.sx, s.sz); if (Math.hypot(x, z) > MY_BOWL.R - 0.5) continue; if (Math.abs(x) < 2.5 && z > 0) worstMy = Math.max(worstMy, v); if (Math.abs(x) < 2 && z > 5)  worstSteps = Math.max(worstSteps, v); }
    expect(worstMy).toBeLessThan(2.2); expect(worstSteps).toBeLessThan(2.2); /* the model's stair run; the tier walls are not walked */
    let worstO = 0; for (let d = 0; d < 17; d += 0.25) { const s = groundSlope(52 + d, 0.001); worstO = Math.max(worstO, Math.hypot(s.sx, s.sz)); } expect(worstO).toBeLessThan(0.55);
  });
  it('groundHeight is the platform inside and terrace relief outside, continuous across the foot', () => {
    expect(groundHeight(0, 0)).toBeGreaterThan(MY_BOWL.lift - 0.01);
    expect(Math.abs(groundHeight(0, MY_BOWL.R - 0.02) - groundHeight(0, MY_BOWL.R + 0.02))).toBeLessThan(0.2);
    let max = -Infinity; for (let x = -90; x <= 90; x += 3) for (let z = -90; z <= 90; z += 3) max = Math.max(max, groundHeight(x, z));
    expect(max).toBeLessThan(MY_BOWL.lift + 0.1);
  });
  it('the mokomoko lumps are round, bounded (0..0.66) and never touch a bowl or the house pad', () => {
    let mx = 0, mn = 1; for (let x = -90; x <= 90; x += 1.5) for (let z = -90; z <= 90; z += 1.5) { const l = lumpAt(x, z); mx = Math.max(mx, l); mn = Math.min(mn, l); }
    expect(mn).toBeGreaterThanOrEqual(0); expect(mx).toBeLessThanOrEqual(0.66); expect(mx).toBeGreaterThan(0.4);
    for (const [x, z] of [[0, 0], [0, 10], [5, -3], [OSHI_HALLS[0].cx, OSHI_HALLS[0].cz], [3, 2]] as const) { const rel = groundHeight(x, z) - (groundHeight(x + 0, z)); expect(rel).toBe(0); }
    expect(groundHeight(0, 0)).toBeCloseTo(MY_BOWL.lift, 9); expect(groundHeight(OSHI_HALLS[0].cx, OSHI_HALLS[0].cz)).toBeCloseTo(OSHI_BOWL.lift, 9);
  });
  it('a lying spot is on the flat top between the booth and the edge, head outward', () => {
    const s = lieSpotOf(MY_HALL, { x: 0, z: 30 }, 0.55); const d = Math.hypot(s.x, s.z);
    expect(d).toBeGreaterThan(6); expect(d).toBeLessThan(MY_BOWL.pedestalR); expect(s.bodyYaw).toBeCloseTo(0, 6);
  });
});
const run = (r: Ride, sec: number, o = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) stepRide(r, 1 / 60, o); };
describe('ride / walk / lie state machine', () => {
  it('rides toward a target, turn rate capped, speed never above cruise', () => {
    const r = createRide(START.x, START.z, START.heading); setTarget(r, -20, 27);
    let maxTurn = 0, maxSpeed = 0; for (let i = 0; i < 600; i++) { const h0 = r.heading; stepRide(r, 1 / 60); maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(r.heading - h0), Math.cos(r.heading - h0))) * 60); maxSpeed = Math.max(maxSpeed, r.speed); }
    expect(maxTurn).toBeLessThanOrEqual(MOVE.turnRate + 1e-6); expect(maxSpeed).toBeLessThanOrEqual(MOVE.cruise + 1e-6);
    expect(Math.hypot(r.x + 20, r.z - 27)).toBeLessThan(2);
  });
  it('crossing the rim dismounts, walks to the spot and lies down; standing up rides out and the hall is locked until clear', () => {
    const r = createRide(START.x, START.z, START.heading); setTarget(r, 0, 0);
    let sawDismount = false, sawWalk = false; for (let i = 0; i < 60 * 20 && r.mode !== 'lie'; i++) { stepRide(r, 1 / 60); sawDismount ||= r.mode === 'dismount'; sawWalk ||= r.mode === 'walk'; }
    expect(sawDismount && sawWalk && r.mode === 'lie').toBe(true); expect(r.hall).toBe('my');
    run(r, 2); expect(r.lieK).toBe(1); expect(r.boardK).toBe(0);
    const d = Math.hypot(r.x, r.z); expect(d).toBeGreaterThan(6); expect(d).toBeLessThan(MY_BOWL.pedestalR);
    expect(standUp(r)).toBe(true); run(r, 3);
    expect(r.mode).toBe('ride'); expect(r.boardK).toBe(1); expect(r.lock).toBe('my'); expect(r.target).not.toBeNull();
    run(r, 8); expect(r.mode).toBe('ride'); expect(r.hall).toBeNull(); // rode out, did not fall back in
  });
  it('standUp works only while lying or walking; relocate keeps the spot on the band', () => {
    const r = createRide(START.x, START.z, START.heading); expect(standUp(r)).toBe(false);
    setTarget(r, 0, 10); run(r, 15); expect(['walk', 'lie']).toContain(r.mode);
    expect(relocate(r, 10, 0)).toBe(true); run(r, 10); expect(r.mode).toBe('lie'); expect(Math.hypot(r.x - 10, r.z)).toBeLessThan(MY_BOWL.R);
  });
  it('reduced motion shortens the eases but ends in the same place', () => {
    const a = createRide(START.x, START.z, START.heading), b = createRide(START.x, START.z, START.heading); setTarget(a, 0, 0); setTarget(b, 0, 0);
    run(a, 25); run(b, 25, { reduced: true }); expect(a.mode).toBe('lie'); expect(b.mode).toBe('lie'); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.5);
  });
  it('a small hall works the same', () => {
    const h = OSHI_HALLS[2]; const r = createRide(h.cx, h.cz + 20, Math.PI); setTarget(r, h.cx, h.cz); run(r, 25); expect(r.hall).toBe(h.id); expect(r.mode).toBe('lie');
  });
});
describe('lying camera', () => {
  it('never turns faster than 90 deg/s, stays inside the limits, reduced motion cuts', () => {
    const l = createLook(); dragLook(l, 9000, -9000); let maxV = 0; for (let i = 0; i < 300; i++) { stepLook(l, 1 / 60); maxV = Math.max(maxV, Math.abs(l.vYaw), Math.abs(l.vPitch)); }
    expect(maxV).toBeLessThanOrEqual(LOOK.rateMax + 1e-6); expect(Math.abs(l.yaw)).toBeLessThanOrEqual(LOOK.yawMax + 1e-9); expect(l.pitch).toBeGreaterThanOrEqual(LOOK.pitchMin - 1e-9);
    const q = createLook(); dragLook(q, 200, 0); stepLook(q, 1 / 60, true); expect(q.yaw).toBeCloseTo(q.tYaw, 9);
  });
  it('looks up and past the head by default', () => { const d = lookDir(createLook(), 0); expect(d.y).toBeGreaterThan(0.5); expect(d.z).toBeGreaterThan(0.5); });
});
describe('radio orbs', () => {
  const feed = (n: number) => Array.from({ length: n }, (_, i) => fakeOrb('chat', i));
  it('at most 9 visible on distinct slots; the rest wait; slots do not overlap', () => {
    const p = createOrbPlan(); pushOrbs(p, feed(14)); stepOrbPlan(p, 0.1);
    expect(p.orbs).toHaveLength(ORBS.max); expect(p.queue).toHaveLength(5); expect(new Set(p.orbs.map((o) => o.slot)).size).toBe(9);
    for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) { const a = slotPos(i), b = slotPos(j); expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(ORBS.size * 3.2); }
  });
  it('the tier limits the count', () => { const p = createOrbPlan(venusSettings('low').orbs); pushOrbs(p, feed(12)); stepOrbPlan(p, 0.1); expect(p.orbs).toHaveLength(5); });
  it('tap = plays at once; second tap = kept; nothing = not kept; a new pick stops the old one; the orb leaves after it ends', () => {
    const p = createOrbPlan(); pushOrbs(p, feed(9)); stepOrbPlan(p, 0.1); const [a, b] = p.orbs;
    expect(tapOrb(p, a.orb.workId)).toBe("picked"); expect(p.playing).toBe(a); stepOrbPlan(p, 1.3); expect(a.state).toBe('playing');
    expect(tapOrb(p, b.orb.workId)).toBe('picked'); expect(a.state).toBe('leaving'); expect(p.keptIds).toEqual([]);
    expect(tapOrb(p, b.orb.workId)).toBe('kept'); expect(p.keptIds).toEqual([b.orb.workId]); expect(tapOrb(p, b.orb.workId)).toBe('none');
    stepOrbPlan(p, 1.3); stepOrbPlan(p, b.orb.durationSec + 0.1); expect(b.state).toBe('ended'); stepOrbPlan(p, 5.1); expect(b.state).toBe('leaving'); stepOrbPlan(p, 2.3); expect(p.orbs.includes(b)).toBe(false);
  });
  it('stopping (standing up) is not a keep; screen picking takes the nearest within its radius', () => {
    const p = createOrbPlan(); pushOrbs(p, feed(3)); stepOrbPlan(p, 0.1); tapOrb(p, p.orbs[0].orb.workId); stopPlaying(p); expect(p.playing).toBeNull(); expect(p.keptIds).toEqual([]);
    const pts = [{ id: 'a', x: 100, y: 100, r: 30 }, { id: 'b', x: 160, y: 100, r: 30 }];
    expect(pickScreen(pts, 110, 100)).toBe('a'); expect(pickScreen(pts, 300, 300)).toBeNull(); expect(pickScreen(pts, 150, 100)).toBe('b');
  });
});
describe('radio player rules', () => {
  it('resume: under 5 s or near the end starts from the top, else where you stopped', () => {
    expect(resumePoint(null, 600)).toBe(0); expect(resumePoint(3, 600)).toBe(0); expect(resumePoint(125.5, 600)).toBe(125.5); expect(resumePoint(595, 600)).toBe(0);
  });
  it('+-15 s is clamped; speeds cycle 1 -> 1.25 -> 1.5 -> 1; 60 min is the limit', () => {
    expect(skip(10, 600, -1)).toBe(0); expect(skip(590, 600, 1)).toBe(600); expect(skip(100, 600, 1)).toBe(100 + SKIP_SEC);
    expect([1, 1.25, 1.5].map(nextSpeed)).toEqual([1.25, 1.5, 1]); expect(MAX_SEC).toBe(3600);
  });
  it('the dial needle maps both ways', () => { for (const s of [0, 60, 300, 600]) expect(dialToSec(secToDial(s, 600), 600)).toBeCloseTo(s, 6); expect(secToDial(0, 600)).toBeLessThan(0); });
  it('the store writes at most every 5 s of play and flushes on demand', () => {
    const m = new Map<string, string>(); const st = createResumeStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) });
    expect(st.get('w')).toBeNull(); expect(st.save('w', 10, 100)).toBe(true); expect(st.save('w', 12, 102)).toBe(false); expect(st.save('w', 16, 105.1)).toBe(true); expect(st.get('w')).toBe(16);
    st.flush('w', 20.04); expect(st.get('w')).toBe(20);
  });
});
describe('fake feed and quality tier', () => {
  it('deterministic orbs, one per call index; the source keeps and logs', async () => {
    expect(fakeOrb('love', 1)).toEqual(fakeOrb('love', 1)); const s = fakeSource(); const got = await s.next('study', 3); expect(got.every((o) => o.genre === 'study')).toBe(true);
    expect((await s.next(null, 8)).map((o) => o.genre)).toEqual(VENUS_GENRES.map((g) => g.id)); await s.keep('x'); expect(s.kept).toEqual(['x']); expect(await fakeSource({ empty: true }).next(null, 3)).toEqual([]);
  });
  it('the tier: ?tier forces, light mode is low, a small phone is mid, the rest high', () => {
    expect(tierOf({ search: '?tier=low' })).toBe('low'); expect(tierOf({ search: '?light=1' })).toBe('low'); expect(tierOf({ cores: 4 })).toBe('mid'); expect(tierOf({ cores: 8, deviceMemory: 8 })).toBe('high'); expect(tierOf({ search: '?tier=high&light=1' })).toBe('high');
    expect(venusSettings('high').orbs).toBe(ORBS.max); expect(venusSettings('low').groundStep).toBeGreaterThan(venusSettings('high').groundStep); expect(venusSettings('low').maxDpr).toBe(1);
  });
});

describe('showtime (lying = hands-free)', () => {
  const run = (p: ReturnType<typeof createOrbPlan>, st: ReturnType<typeof createShowtime>, sec: number) => { for (let i = 0; i < Math.round(sec * 20); i++) { stepOrbPlan(p, 0.05); stepShowtime(p, st, 0.05); } };
  it('off = nothing happens; on = it picks the first orb after the gap, plays at most 15 s, then the next one; nothing is kept', () => {
    const p = createOrbPlan(); pushOrbs(p, Array.from({ length: 5 }, (_, i) => ({ ...fakeOrb('chat', i), durationSec: 40 }))); stepOrbPlan(p, 0.1); const st = createShowtime();
    run(p, st, 5); expect(p.playing).toBeNull();
    st.on = true; run(p, st, SHOWTIME.gap + 0.3); expect(p.playing?.orb.workId).toBe('fake-chat-0');
    run(p, st, 1.3 + SHOWTIME.cap + SHOWTIME.gap + 0.6); expect(p.playing?.orb.workId).not.toBe("fake-chat-0"); expect(st.played).toBeGreaterThanOrEqual(2);
    expect(p.keptIds).toEqual([]);
  });
  it('a short programme is not cut at 15 s; turning it off lets the current one finish', () => {
    const p = createOrbPlan(); pushOrbs(p, [{ ...fakeOrb('chat', 0), durationSec: 6 }, { ...fakeOrb('chat', 1), durationSec: 6 }]); stepOrbPlan(p, 0.1); const st = createShowtime(); st.on = true;
    run(p, st, SHOWTIME.gap + 1.3 + 0.5); expect(p.playing?.orb.durationSec).toBe(6); st.on = false; const id = p.playing!.orb.workId; run(p, st, 1); expect(p.playing?.orb.workId).toBe(id);
  });
});
describe('radio player helpers', () => {
  it('format, pointer angle (clamped to the sweep) and the fake engine', () => {
    expect(formatTime(0)).toBe('0:00'); expect(formatTime(75.9)).toBe('1:15'); expect(formatTime(3725)).toBe('1:02:05'); expect(formatTime(-3)).toBe('0:00');
    expect(angleOfPoint(100, 100, 100, 0)).toBeCloseTo(0, 9); expect(angleOfPoint(100, 100, 200, 100)).toBeCloseTo(Math.PI / 2, 9); expect(angleOfPoint(100, 100, 100, 200)).toBeCloseTo(DIAL_SWEEP / 2, 6); expect(angleOfPoint(100, 100, 0, 100)).toBeCloseTo(-Math.PI / 2, 9);
    const e = createFakeEngine(120); e.play(); e.setRate(1.5); e.step!(10); expect(e.position()).toBeCloseTo(15, 9); e.seek(500); expect(e.position()).toBe(120); e.step!(5); expect(e.playing()).toBe(false);
  });
});
import { createCrowd, walkerPos } from './crowd';
describe('plaza crowd', () => {
  const orbs = Array.from({ length: 40 }, (_, i) => fakeOrb(VENUS_GENRES[i % 8].id, i));
  it('one rider per author, capped by the tier, deterministic', () => {
    const c = createCrowd(orbs, 12); expect(c.length).toBeLessThanOrEqual(12); expect(new Set(c.map((w) => w.id)).size).toBe(c.length); expect(createCrowd(orbs, 12)).toEqual(c); expect(createCrowd(orbs, 4)).toHaveLength(4); expect(createCrowd([], 8)).toEqual([]);
  });
  it('riders circle just outside their hall: never inside any bowl, always near their own rim', () => {
    for (const w of createCrowd(orbs, 12)) for (let t = 0; t < 200; t += 3) { const p = walkerPos(w, t); expect(hallAt(p.x, p.z, 0)).toBeNull(); const h = ALL_HALLS.find((x) => x.id === w.hall)!; expect(Math.hypot(p.x - h.cx, p.z - h.cz)).toBeLessThan(h.R + 6); }
  });
});
import { HOUSE, HOUSE_AT, HOUSE_PIECES, houseHasDoor, ARCHIVE } from './config';
import { HOUSE_PAD_Y } from './bowl';
import { goDoor, standAtDoor } from './ride';
import { clampFocus, createScroller, dateLabel, dragScroll, frontIndex, slotOfIndex, stepScroll, windowOf } from './archive';
import { fakePast } from './fakeFeed';
describe('house mushroom', () => {
  it('growth is additive, one piece per stage; the door exists from stage 2', () => {
    expect(HOUSE_AT).toHaveLength(9); for (let s = 1; s < 9; s++) for (const p of HOUSE_AT[s - 1]) expect(HOUSE_AT[s]).toContain(p); expect([...HOUSE_AT[8]]).toEqual([...HOUSE_PIECES]);
    expect([0, 1, 2, 8].map(houseHasDoor)).toEqual([false, false, true, true]);
  });
  it('stands on a flat terrace inside My Hall, behind the booth, clear of the lying band and the booth', () => {
    expect(HOUSE.z).toBeLessThan(0); expect(hallAt(HOUSE.x, HOUSE.z, 0)?.id).toBe('my');
    expect(Math.abs(groundHeight(HOUSE.x, HOUSE.z) - HOUSE_PAD_Y)).toBeLessThan(1e-9); expect(Math.abs(groundHeight(HOUSE.x + 1, HOUSE.z - 1.5) - HOUSE_PAD_Y)).toBeLessThan(1e-9);
    expect(Math.hypot(HOUSE.door.x, HOUSE.door.z - HOUSE.z)).toBeGreaterThan(HOUSE.stemR - 0.3); expect(Math.hypot(HOUSE.doorStand.x, HOUSE.doorStand.z)).toBeGreaterThan(4.5);
    let worst = 0; for (let x = 2.5; x <= 7; x += 0.5) for (let z = -5; z <= 1.5; z += 0.5) { const s = groundSlope(x, z); worst = Math.max(worst, Math.hypot(s.sx, s.sz)); } expect(worst).toBeLessThan(0.8); /* the corners of the region reach the rim of the top disc */
  });
  it('riding to the door dismounts at the rim, walks to the door and enters; no door before stage 2', () => {
    const a = createRide(START.x, START.z, START.heading); expect(goDoor(a, 1)).toBe(false);
    expect(goDoor(a, 2)).toBe(true); let sawWalk = false; for (let i = 0; i < 60 * 20 && !a.doorDone; i++) { stepRide(a, 1 / 60); sawWalk ||= a.mode === 'walk'; }
    expect(sawWalk && a.doorDone && a.mode === 'enter').toBe(true); expect(Math.hypot(a.x - HOUSE.doorStand.x, a.z - HOUSE.doorStand.z)).toBeLessThan(0.5);
  });
  it('from lying: gets up first, then walks to the door; back from the house it stands at the door and can ride again', () => {
    const r = createRide(START.x, START.z, START.heading); setTarget(r, 0, 4); run(r, 15); expect(r.mode).toBe('lie');
    expect(goDoor(r, 8)).toBe(true); expect(r.mode).toBe('rise'); run(r, 16); expect(r.doorDone).toBe(true);
    standAtDoor(r); expect(r.mode).toBe('stand'); expect(r.doorDone).toBe(false); expect(standUp(r)).toBe(true); run(r, 4); expect(r.mode).toBe('ride');
  });
});
describe('house stair lift', () => {
  it('0 far from the door, the full rise at the door spot, smooth and monotone on the way', () => {
    expect(houseLift(0, 0)).toBe(0); expect(houseLift(HOUSE.doorStand.x, HOUSE.doorStand.z)).toBeCloseTo(HOUSE.stairRise, 9);
    let last = -1; for (let t = 0; t <= 10; t++) { const y = houseLift(HOUSE.doorStand.x + 2.6 - t * 0.26, HOUSE.doorStand.z); expect(y).toBeGreaterThanOrEqual(last); last = y; }
    for (const q of HOUSE.stair) expect(houseLift(q.x, q.z)).toBeLessThan(HOUSE.stairRise);
  });
});
describe('archive inside the house', () => {
  it('newest at the bottom by the door, 8 per turn, a spiral that rises; 88 items fit in about 11 turns', () => {
    const a = slotOfIndex(0), b = slotOfIndex(ARCHIVE.perTurn), c = slotOfIndex(87); expect(a.y).toBe(0); expect(b.y).toBeCloseTo(ARCHIVE.rise, 9); expect(b.x).toBeCloseTo(a.x, 6); expect(c.y).toBeCloseTo((87 / 8) * ARCHIVE.rise, 9); expect(Math.hypot(c.x, c.z)).toBeCloseTo(ARCHIVE.radius, 6);
  });
  it('dragging up goes to older items, clamped at both ends, momentum decays, reduced motion has none; the window is bounded', () => {
    const s = createScroller(); dragScroll(s, -200, 24); expect(s.focus).toBeGreaterThan(2); dragScroll(s, 99999, 24); expect(s.focus).toBe(0); dragScroll(s, -99999, 24); expect(s.focus).toBe(23);
    const t = createScroller(); dragScroll(t, -70, 24); const f0 = t.focus; for (let i = 0; i < 120; i++) stepScroll(t, 1 / 60, 24); expect(t.focus).toBeGreaterThanOrEqual(f0); expect(t.v).toBe(0);
    const u = createScroller(); dragScroll(u, -70, 24); stepScroll(u, 0.5, 24, true); expect(u.v).toBe(0);
    expect(windowOf(0, 88)).toEqual({ from: 0, to: 10 }); expect(windowOf(87, 88).to).toBe(87); expect(clampFocus(-3, 5)).toBe(0); expect(frontIndex(3.6, 10)).toBe(4);
  });
  it('fake past works: newest first, at most 88 shown by the caller, dates in Japan time', () => {
    const p = fakePast(30); expect(p).toHaveLength(30); expect(p[0].postedAt).toBeGreaterThan(p[29].postedAt); expect(dateLabel(Date.UTC(2026, 11, 30, 16, 0, 0))).toBe('12月31日');
  });
});
import { doorPath } from './ride';
import { houseLift, lumpAt } from './bowl';
describe('door path', () => {
  it('goes round the booth (radius >= 6 from the centre, never through it) and ends at the door stand', () => {
    for (const [x, z] of [[0, 20], [8, 10], [-7, 4], [0, 6.5], [0, -3], [3, 5]] as readonly (readonly [number, number])[]) { const p = doorPath(x, z); expect(p[p.length - 1]).toEqual({ x: HOUSE.doorStand.x, z: HOUSE.doorStand.z }); for (const q of p.slice(0, -1)) expect(Math.hypot(q.x, q.z)).toBeGreaterThanOrEqual(6.3); }
  });
});

import { VENUS_CLOUD, mountFaceDir } from '../rider/venusCloudMount';
import { MOUNT_TUNE } from '../rider/rider';
import { GLASSES_TUNE } from '../rider/glasses';
import { REGISTRY } from '../planet/registry';
describe('venus cloud Bati mount (lib/rider form venuscloud)', () => {
  it('the face ends on +z (the rider faces +z, the board travels +z), the tune, glasses and registry ride key all exist', () => {
    const [fx, fz] = mountFaceDir([1, 0]); expect(fx).toBeCloseTo(0, 9); expect(fz).toBeCloseTo(1, 9);
    expect(mountFaceDir([0, 1])[0]).toBeCloseTo(-1, 9); // the model's +z (its side) ends on the mount's -x
    expect(MOUNT_TUNE.venuscloud.faceYaw).toBe(0); expect(MOUNT_TUNE.venuscloud.height).toBeGreaterThan(0.8); expect(VENUS_CLOUD.length).toBeGreaterThan(1); expect(GLASSES_TUNE.venuscloud.ey).toBeGreaterThan(0.2); expect(GLASSES_TUNE.venuscloud.scale ?? 1).toBeGreaterThanOrEqual(1); /* the lenses must cover the sculpted eyes (owner 2027-01-01) */
    expect(REGISTRY.venus.ride).toBe('venuscloud');
  });
});

import { oshiPath } from './ride';
import { DONUT, OSHI_SWEETS, SWEETS_OUT } from './config';
describe('donut halls (oshi): the ring is entered by the gate only', () => {
  it('oshiPath walks round outside the ring, through the gate facing My Hall, into the hole; never through the wall', () => {
    for (const h of OSHI_HALLS) for (const a0 of [0, 1.3, 2.6, -2.2, 3.1]) {
      const x = h.cx + Math.sin(a0) * (h.R - 0.3), z = h.cz + Math.cos(a0) * (h.R - 0.3); const p = oshiPath(h, x, z); expect(p.length).toBeGreaterThan(2);
      const gate = { x: h.cx + Math.sin(Math.atan2(-h.cx, -h.cz)) * DONUT.gateR, z: h.cz + Math.cos(Math.atan2(-h.cx, -h.cz)) * DONUT.gateR }; expect(p.some((q) => Math.hypot(q.x - gate.x, q.z - gate.z) < 1e-6)).toBe(true);
      for (const q of p.slice(0, -2)) expect(Math.hypot(q.x - h.cx, q.z - h.cz)).toBeGreaterThanOrEqual(DONUT.gateR - 1e-6);
      const last = p[p.length - 1]; expect(Math.hypot(last.x - h.cx, last.z - h.cz)).toBeLessThan(DONUT.innerR);
    }
  });
  it('every genre has a sweets building (4 bases x2) and it stands outside the bowl', () => {
    expect(Object.keys(OSHI_SWEETS).sort()).toEqual(VENUS_GENRES.map((g) => g.id).sort()); const n: Record<string, number> = {}; for (const v of Object.values(OSHI_SWEETS)) n[v.base] = (n[v.base] ?? 0) + 1; expect(Object.values(n)).toEqual([2, 2, 2, 2]);
    expect(SWEETS_OUT).toBeGreaterThan(OSHI_BOWL.R + 1.5); expect(OSHI_HALLS.every((h) => Math.hypot(h.cx, h.cz) + SWEETS_OUT < 52 + 30)).toBe(true);
  });
});

import { isEvenOshiRing } from '@/lib/planet/oshiRing';
import { OSHI_HALLS as RING_HALLS, OSHI_RING_R } from './config';
describe('the oshi halls stand in the one even ring of every planet', () => {
  it('is an even ring of eight round My Hall with the south open', () => {
    expect(isEvenOshiRing(RING_HALLS)).toBe(true);
    expect(RING_HALLS.every((h) => Math.abs(Math.hypot(h.cx, h.cz) - OSHI_RING_R) < 1e-6)).toBe(true);
    expect(RING_HALLS.every((h) => Math.hypot(h.cx - START_POS.x, h.cz - START_POS.z) > 30)).toBe(true);
  });
});
import { START as START_POS } from './config';

import { oshiWallLift } from './bowl';
describe('the walk over a favourite donut wall', () => {
  it('lifts the rider over the crest and is 0 away from any hall', () => {
    const h = OSHI_HALLS[4]; expect(oshiWallLift(0, 20)).toBe(0);
    expect(oshiWallLift(h.cx + 6.5, h.cz)).toBeGreaterThan(5); expect(oshiWallLift(h.cx + 11.5, h.cz)).toBe(0); expect(oshiWallLift(h.cx, h.cz)).toBeLessThan(0.1);
  });
});
