import { describe, expect, it } from 'vitest';
import { DESCEND_RANGE, PUBLIC_GENRES, SKY, canDescend, chunkCourse, coursesNear, identityIndex, identityOf, nearestOfGenre, parseCourseId, rangeScale } from './skyField';
import { FLIGHT, createFlight, flyTo, updateFlight } from './flight';

describe('sky field', () => {
  it('the origin chunk is empty; the same chunk always gives the same course (deterministic); ぐち never appears', () => {
    expect(chunkCourse(0, 0)).toBeNull(); expect(chunkCourse(3, -2)).toEqual(chunkCourse(3, -2));
    for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) { const c = chunkCourse(i, j); if (c) { expect((c.genre as string)).not.toBe('vent'); expect(PUBLIC_GENRES).toContain(c.genre); expect([0, 1, 2]).toContain(c.variant); } }
  });
  it('about 85 % of chunks hold a course, the 21 identities (7 genres x 3 shapes) all occur', () => {
    let n = 0, t = 0; const ids = new Set<string>(); for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) { if (!i && !j) continue; t++; const c = chunkCourse(i, j); if (c) { n++; ids.add(c.genre + c.variant); } }
    expect(n / t).toBeGreaterThan(0.8); expect(n / t).toBeLessThan(0.9); expect(ids.size).toBe(21);
  });
  it('MIN_SAME: neighbouring chunks never repeat an identity and two copies are at least 2 chunks apart', () => {
    for (let i = -25; i <= 25; i++) for (let j = -25; j <= 25; j++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [1, -1]]) expect(identityIndex(i, j)).not.toBe(identityIndex(i + a, j + b));
    let min = 99; for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) if ((a || b) && identityIndex(a, b) === identityIndex(0, 0)) min = Math.min(min, Math.hypot(a, b)); expect(min).toBeGreaterThanOrEqual(2.2);
    expect(identityOf(20)).toEqual({ genre: 'voiceplay', variant: 2 });
  });
  it('courses stay inside their chunk with room to spare (the sky footprint ~ 40-55 u of the 110 u chunk) and never overlap neighbours', () => {
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const c = chunkCourse(i, j); if (!c) continue; expect(Math.abs(c.x - i * SKY.chunk)).toBeLessThanOrEqual(SKY.jitter + 1e-9); expect(Math.abs(c.z - j * SKY.chunk)).toBeLessThanOrEqual(SKY.jitter + 1e-9); }
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const a = chunkCourse(i, j), b = chunkCourse(i + 1, j); if (a && b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(SKY.chunk - 2 * SKY.jitter - 1); }
  });
  it('the live cap: at most 9 courses, nearest first, all within range', () => {
    for (const [x, z] of [[0, 0], [500, -300], [-1234, 777]]) { const l = coursesNear(x, z); expect(l.length).toBeLessThanOrEqual(SKY.cap); expect(l.length).toBeGreaterThan(3); let p = 0; for (const c of l) { const d = Math.hypot(c.x - x, c.z - z); expect(d).toBeLessThanOrEqual(SKY.range); expect(d).toBeGreaterThanOrEqual(p - 1e-9); p = d; } }
  });
  it('every public genre is reachable: the nearest instance is found within a few chunks of the start, and it is really the nearest', () => {
    for (const g of PUBLIC_GENRES) { const c = nearestOfGenre(0, 0, g)!; expect(c).not.toBeNull(); expect(c.genre).toBe(g); expect(Math.hypot(c.x, c.z)).toBeLessThan(SKY.chunk * 5);
      let best = Infinity; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const k = chunkCourse(i, j); if (k?.genre === g) best = Math.min(best, Math.hypot(k.x, k.z)); } expect(Math.hypot(c.x, c.z)).toBeCloseTo(best, 6); }
    expect(nearestOfGenre(0, 0, 'vent' as never)).toBeNull();
  });
  it('the 降りる range, the rise-in scale and the course id round trip', () => {
    const c = chunkCourse(2, 1)!; expect(canDescend(c, c.x + DESCEND_RANGE - 1, c.z)).toBe(true); expect(canDescend(c, c.x + DESCEND_RANGE + 1, c.z)).toBe(false);
    expect(rangeScale(0)).toBe(1); expect(rangeScale(SKY.range)).toBe(0); expect(rangeScale(SKY.range - 15)).toBeGreaterThan(0.3); expect(parseCourseId(c.id)).toEqual({ cx: 2, cz: 1 }); expect(parseCourseId('nope')).toBeNull();
  });
});

describe('free flight (turn, then go)', () => {
  const run = (f: ReturnType<typeof createFlight>, s: { x: number; z: number } | null, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) updateFlight(f, 1 / 60, s); return f; };
  it('turns first (rate capped) and speeds up only as it faces the stick; screen up (z -) flies north', () => {
    const f = createFlight(0, 0, Math.PI / 2); updateFlight(f, 1 / 60, { x: 0, z: -1 }); expect(Math.abs(f.heading - Math.PI / 2)).toBeLessThan(FLIGHT.turnRate / 60 + 1e-9); expect(f.speed).toBeLessThan(1);
    run(f, { x: 0, z: -1 }, 4); expect(f.z).toBeLessThan(-30); expect(Math.abs(f.x)).toBeLessThan(40); expect(f.speed).toBeGreaterThan(FLIGHT.speed * 0.9);
  });
  it('speed never exceeds the cruise, no stick = it slows to a stop, altitude is not part of the state', () => {
    const f = createFlight(); let max = 0; for (let t = 0; t < 6; t += 1 / 60) { updateFlight(f, 1 / 60, { x: 3, z: 0 }); max = Math.max(max, f.speed); } expect(max).toBeLessThanOrEqual(FLIGHT.speed + 1e-9); run(f, null, 3); expect(f.speed).toBeLessThan(0.5);
  });
  it('autopilot flies to the point and stops there (arrived); the stick cancels it', () => {
    const f = createFlight(); flyTo(f, 200, -150); let t = 0; while (!f.arrived && t < 60) { updateFlight(f, 1 / 60, null); t += 1 / 60; } expect(f.arrived).toBe(true); expect(Math.hypot(f.x - 200, f.z + 150)).toBeLessThan(FLIGHT.arrive + 3); expect(t).toBeLessThan(25);
    const g = createFlight(); flyTo(g, 100, 0); updateFlight(g, 1 / 60, { x: 0, z: 1 }); expect(g.auto).toBeNull();
  });
  it('the turn rate is bounded (bank source) and reduced motion turns slower', () => {
    const f = createFlight(0, 0, 0); let m = 0; for (let t = 0; t < 2; t += 1 / 60) { updateFlight(f, 1 / 60, { x: -1, z: -1 }); m = Math.max(m, Math.abs(f.turn)); } expect(m).toBeLessThanOrEqual(FLIGHT.turnRate + 1e-6);
    const a = createFlight(0, 0, 0), b = createFlight(0, 0, 0); for (let t = 0; t < 0.5; t += 1 / 60) { updateFlight(a, 1 / 60, { x: 1, z: 0 }); updateFlight(b, 1 / 60, { x: 1, z: 0 }, true); } expect(Math.abs(b.heading)).toBeLessThan(Math.abs(a.heading));
  });
});

import { withOshi } from './skyField';
describe('推し weighting', () => {
  it('a loved genre appears about 1.5-2.2 x as often, deterministically; without 推し nothing changes; ぐち is never produced', () => {
    const count = (oshi?: readonly string[]) => { let n = 0, t = 0; for (let i = -25; i <= 25; i++) for (let j = -25; j <= 25; j++) { const c = withOshi(chunkCourse(i, j), oshi as never); if (c) { t++; if (c.genre === 'game') n++; } } return { n, t }; };
    const a = count(), b = count(['game']); expect(b.n / a.n).toBeGreaterThan(1.5); expect(b.n / a.n).toBeLessThan(2.4); expect(b.t).toBe(a.t); expect(count(['game'])).toEqual(b);
    for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { expect(withOshi(chunkCourse(i, j), undefined)).toEqual(chunkCourse(i, j)); expect(withOshi(chunkCourse(i, j), ['vent' as never])?.genre).toBe(chunkCourse(i, j)?.genre); }
    expect(nearestOfGenre(0, 0, 'game', 14, ['game'])?.genre).toBe('game');
  });
});
