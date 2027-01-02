import { describe, expect, it } from 'vitest';
import { ALL_SITES, MARS_GENRES, MY_SITE, OSHI_SITES, START, WALL, hasPiece, stageOfWorks } from './config';
import { createRide, leave, setTarget, stepRide, type Ride } from './ride';
import { aroundCapacity, placeAround } from './around';
import { fakePast, fakeSource, flying } from './fakeFeed';
import { clampTurn, spotOf } from './wall';
import { groundHeight } from './ground';

const run = (r: Ride, sec: number, until: (r: Ride) => boolean, stage = 8) => { for (let i = 0; i < sec * 60 && !until(r); i++) { stepRide(r, 1 / 60, { stage }); for (const s of ALL_SITES) expect(Math.hypot(r.x - s.cx, r.z - s.cz)).toBeGreaterThan(s.solid - 0.01); } };
describe('My Mars logic (independent of the look)', () => {
  it('8 oshi places in a ring that do not overlap each other or the centre', () => {
    expect(MARS_GENRES).toHaveLength(8); expect(new Set(MARS_GENRES.map((g) => g.id)).size).toBe(8);
    for (const a of ALL_SITES) for (const b of ALL_SITES) if (a !== b) expect(Math.hypot(a.cx - b.cx, a.cz - b.cz)).toBeGreaterThan(a.R + b.R - 0.5);
  });
  it('from the start every place can be reached without going through a building, and left again', () => {
    for (const s of ALL_SITES) { const r = createRide(START.x, START.z, START.heading); setTarget(r, s.cx, s.cz); run(r, 60, (q) => q.mode === 'watch' || q.mode === 'door'); expect(r.mode).toBe(s.kind === 'my' ? 'door' : 'watch'); expect(r.site).toBe(s.id); leave(r); run(r, 3, (q) => q.mode === 'ride'); setTarget(r, START.x, START.z); run(r, 60, (q) => q.target === null); expect(r.mode).toBe('ride'); expect(Math.hypot(r.x - START.x, r.z - START.z)).toBeLessThan(2); }
  });
  it('passing a place does not stop the ride; without a door (stage below 2) the centre does not open', () => {
    const far = OSHI_SITES[0]; const r = createRide(0, 13, Math.PI); setTarget(r, far.cx - 12, far.cz - 8); run(r, 40, (q) => q.target === null); expect(r.mode).toBe('ride');
    const q = createRide(START.x, START.z, START.heading); setTarget(q, MY_SITE.cx, MY_SITE.cz); run(q, 20, (x) => x.mode === 'door', 1); expect(q.mode).toBe('ride');
  });
  it('88 h: only flying films of others, at most the cap', async () => {
    const now = 1e12; const f = fakePast(1, now)[0]; expect(flying({ ...f, postedAt: now - 88 * 3_600_000 + 1 }, now)).toBe(true); expect(flying({ ...f, postedAt: now - 88 * 3_600_000 }, now)).toBe(false);
    const a = await fakeSource({ now }).around(99); expect(a.length).toBeGreaterThan(0); expect(a.every((x) => flying(x, now))).toBe(true); expect(placeAround(a, 1, 99).length).toBeLessThanOrEqual(aroundCapacity()); expect(fakePast(500)).toHaveLength(WALL.cap);
  });
  it('the film wall gives all 88 films their own spot; growth is additive; the ground is flat under buildings', () => {
    expect(new Set(Array.from({ length: 88 }, (_, n) => { const s = spotOf(n); return `${s.side},${s.col},${s.row}`; })).size).toBe(88); expect(Math.max(...Array.from({ length: 88 }, (_, n) => Math.abs(spotOf(n).angle)))).toBeLessThan(Math.PI); expect(clampTurn(9, 88)).toBeGreaterThan(spotOf(87).angle * -1 - 0.3);
    expect(stageOfWorks(0)).toBe(0); expect(stageOfWorks(88)).toBe(8); expect(hasPiece(2, 'theatre')).toBe(true); expect(hasPiece(1, 'theatre')).toBe(false); for (const s of ALL_SITES) expect(Math.abs(groundHeight(s.cx, s.cz))).toBeLessThan(1e-9);
  });
});
