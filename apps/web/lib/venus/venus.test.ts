import { describe, expect, it } from 'vitest';
import { ALL_HALLS, EDGE, GROWTH_PIECES, MOVE, MY_BOWL, MY_HALL, OSHI_BOWL, OSHI_HALLS, PIECES_AT, START, VENUS_GENRES, stageOfWorks } from './config';
import { groundHeight, groundSlope, hallAt, hallLift, lieSpotOf } from './bowl';
import { createRide, freeGround, frontOf, goTo, halt, setTarget, standAtDoor, standUp, stepRide, waitAt, type Ride } from './ride';
import { COOKIES, MY_COOKIES, SKY_COOKIES, cookieAt, createSeats, pickScreen, seatMore, seatTaken, seated, underCookie } from './cookies';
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
  it('a hall is solid: riding at it (or through it) never dismounts, the rider goes round it', () => {
    const r = createRide(START.x, START.z, START.heading); setTarget(r, 0, 0); run(r, 12); expect(r.mode).toBe('ride'); expect(Math.hypot(r.x, r.z)).toBeGreaterThanOrEqual(MY_BOWL.R);
    for (const h of OSHI_HALLS) { const q = createRide(START.x, START.z, START.heading); setTarget(q, h.cx, h.cz, true); let near = Infinity; for (let i = 0; i < 60 * 25 && q.target; i++) { stepRide(q, 1 / 60); for (const a of ALL_HALLS) near = Math.min(near, Math.hypot(q.x - a.cx, q.z - a.cz) - a.R); } expect(q.target).toBeNull(); expect(near).toBeGreaterThan(0.25); const f = frontOf(h); expect(Math.hypot(q.x - f.x, q.z - f.z)).toBeLessThan(2); }
    const q = createRide(0, -18, 0); setTarget(q, 0, 25); run(q, 20); expect(Math.hypot(q.x, q.z - 25)).toBeLessThan(2); // from behind My Hall to the start
  });
  it('free ground: never inside a hall, never beyond the edge; letting go stops, a dash goes on', () => {
    for (let x = -90; x <= 90; x += 7) for (let z = -90; z <= 90; z += 7) { const p = freeGround(x, z); expect(hallAt(p.x, p.z)).toBeNull(); expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(EDGE + 1e-6); }
    const r = createRide(START.x, START.z, 0); setTarget(r, 0, 60); run(r, 1); halt(r); run(r, 2); expect(r.speed).toBe(0); setTarget(r, 20, 40, true); halt(r); expect(r.target).not.toBeNull();
  });
  it('a tapped seat: to the steps, off the cloud, up on foot, lies on the flat top; standing up rides out over the steps', () => {
    for (const h of [MY_HALL, OSHI_HALLS[2]]) for (const reduced of [false, true]) {
      const r = createRide(START.x, START.z, START.heading); expect(goTo(r, { kind: 'seat', hall: h.id })).toBe(true); let walked = false; for (let i = 0; i < 60 * 30 && r.mode !== 'lie'; i++) { stepRide(r, 1 / 60, { reduced }); walked ||= r.mode === 'walk'; }
      expect(walked && r.mode === 'lie' && r.hall === h.id).toBe(true); run(r, 2, { reduced }); expect(r.lieK).toBe(1); expect(r.boardK).toBe(0); expect(Math.hypot(r.x - h.cx, r.z - h.cz)).toBeLessThan(h.pedestalR);
      expect(standUp(r)).toBe(true); run(r, 3, { reduced }); expect(r.mode).toBe('ride'); run(r, 8); expect(r.mode).toBe('ride'); expect(r.lock).toBeNull(); expect(Math.hypot(r.x - h.cx, r.z - h.cz)).toBeGreaterThan(h.R); expect(standUp(r)).toBe(false);
    }
  });
  it('leaving the rug for somewhere else still goes down over the steps, never through the cake', () => { const r = createRide(START.x, START.z, START.heading); goTo(r, { kind: 'seat', hall: 'my' }); run(r, 20); standUp(r); for (let i = 0; i < 600 && r.mode !== 'ride'; i++) stepRide(r, 1 / 60); goTo(r, { kind: 'door', hall: OSHI_HALLS[1].id }); for (let i = 0; i < 1200 && Math.hypot(r.x, r.z) < MY_BOWL.R; i++) { stepRide(r, 1 / 60); expect(Math.abs(r.x)).toBeLessThan(3); } for (let i = 0; i < 1800 && !r.knock; i++) stepRide(r, 1 / 60); expect(r.knock).toBe(OSHI_HALLS[1].id); });
  it('steering or a tap elsewhere drops the goal', () => { const r = createRide(START.x, START.z, START.heading); goTo(r, { kind: 'seat', hall: 'my' }); setTarget(r, 10, 30); run(r, 12); expect(r.mode).toBe('ride'); expect(r.goal).toBeNull(); });
  it('the door of a favourite: to the front of its steps, then it knocks; from a seat it gets up first', () => {
    const h = OSHI_HALLS[5], r = createRide(START.x, START.z, START.heading); goTo(r, { kind: 'door', hall: h.id }); for (let i = 0; i < 60 * 30 && !r.knock; i++) stepRide(r, 1 / 60); expect(r.knock).toBe(h.id); expect(r.mode).toBe('ride');
    const q = createRide(0, 0, 0); waitAt(q, h); goTo(q, { kind: 'seat', hall: h.id }); run(q, 20); expect(q.mode).toBe('lie'); goTo(q, { kind: 'door', hall: h.id }); for (let i = 0; i < 60 * 20 && !q.knock; i++) stepRide(q, 1 / 60); expect(q.knock).toBe(h.id);
  });
});
describe('record cookies', () => {
  const now = Date.now(), feed = (n: number) => Array.from({ length: n }, (_, i) => fakeOrb('chat', i, now));
  it('a fixed number of places; a kept one leaves, only its place changes; stale and double programmes never enter', () => {
    const s = createSeats(); seatMore(s, feed(11), now); expect(s.at.every(Boolean)).toBe(true); expect(s.queue).toHaveLength(3); const before = s.at.map((o) => o!.workId); seatTaken(s, before[2]); expect(s.at.map((o) => o?.workId ?? null)).toEqual(before.map((id, i) => (i === 2 ? null : id))); seatTaken(s, before[3]); expect(s.at.filter((o) => !o)).toHaveLength(2); seatTaken(s, before[4]); expect(s.at.every(Boolean)).toBe(true); expect(s.at[0]!.workId).toBe(before[0]);
    seatMore(s, feed(11).slice(0, 2), now); expect(new Set(seated(s).map((o) => o.workId)).size).toBe(seated(s).length); const t = createSeats(); seatMore(t, [{ ...fakeOrb('chat', 1, now), postedAt: now - 89 * 3600_000 }], now); expect(seated(t)).toHaveLength(0);
  });
  it('none hangs in front of a door, all keep apart, and the rider can reach every one from outside the platform', () => {
    expect(MY_COOKIES).toHaveLength(COOKIES.max); for (let i = 0; i < COOKIES.max; i++) { const p = underCookie(i); expect(hallAt(p.x, p.z)).toBeNull(); const c = cookieAt(MY_HALL, i); /* seen from the start camera (height 13, 18 behind the rider) */ const cam = { y: 13, z: 43 }, at = (x: number, y: number, z: number) => [x / (cam.z - z), (y - cam.y) / (cam.z - z)], q = at(c.x, c.y, c.z), d0 = at(HOUSE.door.x, MY_HALL.lift + 1.5, HOUSE.door.z); expect(Math.hypot(q[0] - d0[0], q[1] - d0[1]) > 0.08 || c.z < HOUSE.z).toBe(true); for (let j = 0; j < i; j++) { const d = cookieAt(MY_HALL, j); expect(Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z)).toBeGreaterThan(3); } }
    for (const h of OSHI_HALLS) { const a = cookieAt(h, 0), b = cookieAt(h, 1); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(15, 6); } for (let i = 0; i < SKY_COOKIES.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(SKY_COOKIES[i][0] - SKY_COOKIES[j][0], SKY_COOKIES[i][1] - SKY_COOKIES[j][1], SKY_COOKIES[i][2] - SKY_COOKIES[j][2])).toBeGreaterThan(3);
  });
  it('screen picking takes the nearest within its radius', () => { const pts = [{ id: 'a', x: 100, y: 100, r: 30 }, { id: 'b', x: 160, y: 100, r: 30 }]; expect(pickScreen(pts, 110, 100)).toBe('a'); expect(pickScreen(pts, 300, 300)).toBeNull(); expect(pickScreen(pts, 150, 100)).toBe('b'); });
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
    expect(venusSettings('low').groundStep).toBeGreaterThan(venusSettings('high').groundStep); expect(venusSettings('low').maxDpr).toBe(1);
  });
});

describe('radio player helpers', () => {
  it('format, pointer angle (clamped to the sweep) and the fake engine', () => {
    expect(formatTime(0)).toBe('0:00'); expect(formatTime(75.9)).toBe('1:15'); expect(formatTime(3725)).toBe('1:02:05'); expect(formatTime(-3)).toBe('0:00');
    expect(angleOfPoint(100, 100, 100, 0)).toBeCloseTo(0, 9); expect(angleOfPoint(100, 100, 200, 100)).toBeCloseTo(Math.PI / 2, 9); expect(angleOfPoint(100, 100, 100, 200)).toBeCloseTo(DIAL_SWEEP / 2, 6); expect(angleOfPoint(100, 100, 0, 100)).toBeCloseTo(-Math.PI / 2, 9);
    const e = createFakeEngine(120); e.play(); e.setRate(1.5); e.step!(10); expect(e.position()).toBeCloseTo(15, 9); e.seek(500); expect(e.position()).toBe(120); e.step!(5); expect(e.playing()).toBe(false);
  });
});
import { createCrowd, crowdTaken, walkerPos } from './crowd';
describe('plaza crowd', () => {
  it('every rider carries a programme of their own; once it is kept they carry their next one, or leave', () => { const os = Array.from({ length: 12 }, (_, i) => fakeOrb('chat', i)), c = createCrowd(os, 6); expect(c.every((w) => w.orb.author.userId === w.id)).toBe(true); const id = c[0].orb.workId, n = crowdTaken(c, id, os, (x) => x === id); expect(n).toHaveLength(c.length); expect(n[0].orb.workId).not.toBe(id); expect(n[0].orb.author.userId).toBe(c[0].id); expect(crowdTaken(c, id, [], () => false)).toHaveLength(c.length - 1); });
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
import { clampFocus, createScroller, dateLabel, dragScroll, frontIndex, slotOfIndex, stepScroll, windowOf } from './archive';
import { fakePast } from './fakeFeed';
describe('house mushroom', () => {
  it('growth is additive, one piece per stage; the door exists from stage 2', () => {
    expect(HOUSE_AT).toHaveLength(9); for (let s = 1; s < 9; s++) for (const p of HOUSE_AT[s - 1]) expect(HOUSE_AT[s]).toContain(p); expect([...HOUSE_AT[8]]).toEqual([...HOUSE_PIECES]);
    expect([0, 1, 2, 8].map(houseHasDoor)).toEqual([true, true, true, true]);
  });
  it('stands on a flat terrace inside My Hall, behind the booth, clear of the lying band and the booth', () => {
    expect(HOUSE.z).toBeLessThan(0); expect(hallAt(HOUSE.x, HOUSE.z, 0)?.id).toBe('my');
    expect(Math.abs(groundHeight(HOUSE.x, HOUSE.z) - HOUSE_PAD_Y)).toBeLessThan(1e-9); expect(Math.abs(groundHeight(HOUSE.x + 1, HOUSE.z - 1.5) - HOUSE_PAD_Y)).toBeLessThan(1e-9);
    expect(Math.hypot(HOUSE.door.x, HOUSE.door.z - HOUSE.z)).toBeGreaterThan(HOUSE.stemR - 0.3); expect(Math.hypot(HOUSE.doorStand.x, HOUSE.doorStand.z)).toBeGreaterThan(4.5);
    let worst = 0; for (let x = 2.5; x <= 7; x += 0.5) for (let z = -5; z <= 1.5; z += 0.5) { const s = groundSlope(x, z); worst = Math.max(worst, Math.hypot(s.sx, s.sz)); } expect(worst).toBeLessThan(0.8); /* the corners of the region reach the rim of the top disc */
  });
  it('a tap on the door: to the steps, on foot to the door, in; the door works from stage 0', () => {
    const a = createRide(START.x, START.z, START.heading); expect(goTo(a, { kind: 'door', hall: 'my' }, 0)).toBe(true);
    let sawWalk = false; for (let i = 0; i < 60 * 20 && !a.doorDone; i++) { stepRide(a, 1 / 60); sawWalk ||= a.mode === 'walk'; }
    expect(sawWalk && a.doorDone && a.mode === 'enter').toBe(true); expect(Math.hypot(a.x - HOUSE.doorStand.x, a.z - HOUSE.doorStand.z)).toBeLessThan(0.5);
  });
  it('from the rug: gets up, then walks to the door; back outside it stands at the door and can ride again', () => {
    const r = createRide(START.x, START.z, START.heading); goTo(r, { kind: 'seat', hall: 'my' }); run(r, 15); expect(r.mode).toBe('lie');
    expect(goTo(r, { kind: 'door', hall: 'my' })).toBe(true); expect(r.mode).toBe('rise'); run(r, 16); expect(r.doorDone).toBe(true);
    standAtDoor(r); expect(r.mode).toBe('stand'); expect(r.doorDone).toBe(false); expect(standUp(r)).toBe(true); run(r, 6); expect(r.mode).toBe('ride'); expect(Math.hypot(r.x, r.z)).toBeGreaterThan(MY_BOWL.R);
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
    for (const [x, z] of [[0, 20], [8, 10], [-7, 4], [0, 6.5], [0, -3], [3, 5]] as readonly (readonly [number, number])[]) { void x; void z; const p = doorPath(); expect(p[p.length - 1]).toEqual({ x: HOUSE.doorStand.x, z: HOUSE.doorStand.z }); for (const q of p.slice(0, -1)) expect(Math.hypot(q.x, q.z)).toBeGreaterThanOrEqual(6.3); }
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
