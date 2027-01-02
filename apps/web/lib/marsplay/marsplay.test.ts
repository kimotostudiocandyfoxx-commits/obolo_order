import { describe, expect, it } from 'vitest';
import { ALL_SITES, MARS_GENRES, seatOf, MY_SITE, OSHI_SITES, START, THEATRE, WALL, NAMES, hasPiece, stageOfWorks } from './config';
import { createRide, leave, setTarget, stepRide, type Ride } from './ride';
import { aroundCapacity, meetSpot, placeAround, placeOver } from './around';
import { fakePast, fakeSource, flying } from './fakeFeed';
import { freeSpot, groundHeight, pathDist } from './ground';
import { RAIL_LENGTH, pillars, railAt } from './rail';
import { oshi88 } from '@/lib/planet/plaza/rules';
import { readFilm } from './types';
import { isEvenOshiRing } from '@/lib/planet/oshiRing';
import { ACT_MS, MY_ROOM, WING, oshiRoom, wingAt, wingWidth } from './rooms';
import { PLANETS } from '@/lib/planet/planets';
import { REGISTRY } from '@/lib/planet/registry';

const run = (r: Ride, sec: number, until: (r: Ride) => boolean, stage = 8) => { for (let i = 0; i < sec * 60 && !until(r); i++) { stepRide(r, 1 / 60, { stage }); for (const s of ALL_SITES) expect(Math.hypot(r.x - s.cx, r.z - s.cz)).toBeGreaterThan(s.solid - 0.01); } };
describe('My Mars logic (independent of the look)', () => {
  it('8 oshi places in a ring that do not overlap each other or the centre', () => {
    expect(isEvenOshiRing(OSHI_SITES)).toBe(true); expect(Math.hypot(OSHI_SITES[0].cx, OSHI_SITES[0].cz)).toBeGreaterThanOrEqual(THEATRE.top * 2.8);
    expect(MARS_GENRES).toHaveLength(8); expect(new Set(MARS_GENRES.map((g) => g.id)).size).toBe(8);
    for (const a of ALL_SITES) for (const b of ALL_SITES) if (a !== b) expect(Math.hypot(a.cx - b.cx, a.cz - b.cz)).toBeGreaterThan(a.solid + b.solid + 2);
  });
  it('from the start every place can be reached without going through a building, and left again', () => {
    for (const s of ALL_SITES) { const r = createRide(START.x, START.z, START.heading); setTarget(r, s.cx, s.cz); run(r, 40, (q) => q.mode === 'watch' || q.mode === 'door'); expect(r.mode).toBe(s.kind === 'my' ? 'door' : 'watch'); expect(r.site).toBe(s.id); leave(r); run(r, 3, (q) => q.mode === 'ride'); setTarget(r, START.x, START.z); run(r, 60, (q) => q.target === null); expect(r.mode).toBe('ride'); expect(Math.hypot(r.x - START.x, r.z - START.z)).toBeLessThan(2); }
  });
  it('the cart keeps to the paths on its way to a theatre (never through the blossom)', () => {
    for (const s of ALL_SITES) { const r = createRide(START.x, START.z, START.heading); setTarget(r, s.cx, s.cz); let off = 0; for (let i = 0; i < 2400 && r.mode === 'ride'; i++) { stepRide(r, 1 / 60, { stage: 8 }); off = Math.max(off, pathDist(r.x, r.z)); } expect(r.mode).toBe('dismount'); expect(off).toBeLessThan(1.2); }
  });
  it('a finger, a film or home never leads through a door: only a tapped theatre does', () => {
    for (const s of ALL_SITES) { const r = createRide(START.x, START.z, START.heading); setTarget(r, s.cx, s.cz, { free: true }); run(r, 20, (q) => q.target === null || q.mode !== 'ride'); expect(r.mode).toBe('ride'); }
  });
  it('the cart can stop under every floating film, outside the theatres, and comes home along the paths', async () => {
    const f = await fakeSource().around(4); const spots = [...placeAround(f, 1, 9).map((p) => meetSpot(p, null)), ...OSHI_SITES.flatMap((s) => placeOver(f, s, 1).map((p) => meetSpot(p, s)))];
    for (const m of spots) { for (const s of ALL_SITES) expect(Math.hypot(m.x - s.cx, m.z - s.cz)).toBeGreaterThan(s.solid + 0.5); const r = createRide(START.x, START.z, START.heading); setTarget(r, m.x, m.z, { free: true, path: true, dash: true }); run(r, 30, (q) => q.target === null); expect(Math.hypot(r.x - m.x, r.z - m.z)).toBeLessThan(1); setTarget(r, START.x, START.z, { free: true, path: true, dash: true }); run(r, 30, (q) => q.target === null); expect(Math.hypot(r.x - START.x, r.z - START.z)).toBeLessThan(1); }
  });
  it('a cushion is reached from anywhere, one sits down there, not in the room, and gets up again; the leaving rocket finds free ground', () => {
    for (const from of [{ x: START.x, z: START.z }, { x: -30, z: 0 }]) for (const s of ALL_SITES) { const r = createRide(from.x, from.z, Math.PI), q = seatOf(s); setTarget(r, q.x, q.z, { seat: s.id, path: true, dash: true }); for (let i = 0; i < 60 * 40 && r.mode !== 'sit'; i++) { stepRide(r, 1 / 60, { stage: 8 }); expect(['watch', 'door']).not.toContain(r.mode); } expect([r.mode, r.site]).toEqual(['sit', s.id]); expect(Math.hypot(r.x - q.x, r.z - q.z)).toBeLessThan(0.3); leave(r); for (let i = 0; i < 90; i++) stepRide(r, 1 / 60, { stage: 8 }); expect([r.mode, r.seat]).toEqual(['ride', false]); }
    for (const s of ALL_SITES) { const p = freeSpot(s.cx + 1, s.cz + 2); expect(pathDist(p.x, p.z)).toBeLessThan(0); for (const o of ALL_SITES) expect(Math.hypot(p.x - o.cx, p.z - o.cz)).toBeGreaterThan(o.solid + 1.9); }
  });
  it('passing a place does not stop the ride; My Theatre opens at every growth stage', () => {
    const far = OSHI_SITES[0]; const r = createRide(0, 13, Math.PI); setTarget(r, far.cx - 4, far.cz - 9); run(r, 40, (q) => q.target === null); expect(r.mode).toBe('ride');
for (const stage of [0, 1, 2, 5]) { const q = createRide(START.x, START.z, START.heading); setTarget(q, MY_SITE.cx, MY_SITE.cz); run(q, 20, (x) => x.mode === 'door', stage); expect(q.mode).toBe('door'); }
  });
  it('88 h: only flying films of others, at most the cap', async () => {
    const now = 1e12; const f = fakePast(1, now)[0]; expect(flying({ ...f, postedAt: now - 88 * 3_600_000 + 1 }, now)).toBe(true); expect(flying({ ...f, postedAt: now - 88 * 3_600_000 }, now)).toBe(false);
    const a = await fakeSource({ now }).around(99); expect(a.length).toBeGreaterThan(0); expect(a.every((x) => flying(x, now))).toBe(true); expect(placeAround(a, 1, 99).length).toBeLessThanOrEqual(aroundCapacity()); expect(fakePast(500)).toHaveLength(WALL.cap);
  });
  it('inside = older than 88 h, outside = newer, nothing of the 88 h is lost between them', async () => {
    const now = 1e12, s = fakeSource({ now }); for (const g of MARS_GENRES) { const out = await s.flying(g.id, 4), ins = oshi88(await s.gallery(g.id), readFilm, now); expect(out.length).toBeGreaterThan(0); expect(out.every((f) => f.genre === g.id && flying(f, now))).toBe(true); expect(ins).toHaveLength(88); expect(new Set(ins.map((f) => f.id)).size).toBe(88); expect(ins.every((f) => f.genre === g.id && !flying(f, now))).toBe(true); } expect((await s.ownPast()).every((f) => !flying(f, now))).toBe(true);
  });
  it('films over an oshi theatre hang above it, never in front of its door', async () => {
    const f = await fakeSource().flying('anime', 9); for (const s of OSHI_SITES) for (const p of placeOver(f, s, 3)) { expect(p.y).toBeGreaterThan(6.7); expect(p.z).toBeLessThan(s.cz); }
  });
  it('the insides: every film up to 88 has its own place, the first in the frames, the rest on the curtain wall without overlap', () => {
    for (const g of [null, ...MARS_GENRES.map((x) => x.id)]) { const r = g ? oshiRoom(g) : MY_ROOM; expect(r.frames.length).toBeGreaterThanOrEqual(4); for (const q of r.frames) for (const [x, y] of q) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(r.w); expect(y).toBeLessThan(r.h); } expect(wingWidth(r.frames.length, r.frames.length)).toBe(0); const n = WALL.cap - r.frames.length; expect(wingAt(n - 1).right + WING.w).toBeLessThanOrEqual(wingWidth(WALL.cap, r.frames.length)); }
    expect(WING.dx).toBeGreaterThan(WING.w); expect(WING.dy).toBeGreaterThan(WING.h); expect(ACT_MS).toBeLessThanOrEqual(1000);
  });
  it('growth is additive; the ground is flat under buildings', () => {
    expect(stageOfWorks(0)).toBe(0); expect(stageOfWorks(88)).toBe(8); expect(hasPiece(2, 'theatre')).toBe(true); expect(hasPiece(1, 'theatre')).toBe(false); for (const s of ALL_SITES) expect(Math.abs(groundHeight(s.cx, s.cz))).toBeLessThan(1e-9);
  });
  it('the monorail runs outside every theatre and never on the ground way: pillars keep clear of theatres and of the lane, the loop is closed', () => {
    for (const p of pillars()) { for (const s of ALL_SITES) expect(Math.hypot(p.x - s.cx, p.z - s.cz)).toBeGreaterThan(s.solid + 0.3); expect(pathDist(p.x, p.z)).toBeGreaterThan(-0.3); }
    const a = railAt(0), b = railAt(RAIL_LENGTH); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01); for (let s = 0; s < RAIL_LENGTH; s += 1) { const p = railAt(s); for (const q of ALL_SITES) expect(Math.hypot(p.x - q.cx, p.z - q.cz)).toBeGreaterThan(q.solid); if (Math.abs(p.x) < 4) expect(p.z < -36 || p.z > 60).toBe(true); }
  });
  it('names and the closed registry entry', () => { expect(PLANETS.mars.home).toMatchObject({ name: NAMES.mine, oshiName: NAMES.oshi }); expect(REGISTRY.mars).toMatchObject({ available: false, server: 'closed', scene: 'mars', ride: 'popcart' }); });
});
