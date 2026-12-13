import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import { chapterOf, courseStart, isStoredWork, laneX, marsMufo, slotMarks, trioAt, TRIP_BANK_MAX, TRIP_PLANETS, tripRate, tripSpoken, TRIP_VANISH_Y } from './trip';

const w = (over: Partial<HomeWork> = {}): HomeWork => ({ id: 'x', kind: 'planet_post', author: { id: 'a', name: 'あお' }, rel: 'stranger', text: '', url: null, flownAt: '2026-12-13T00:00:00Z', ...over });

describe('旅 template (client 2026-12-13)', () => {
  it('lanes: left trend, centre recommended, right fresh', () => {
    expect(laneX('trend')).toBeLessThan(0);
    expect(laneX('recommended')).toBe(0);
    expect(laneX('fresh')).toBeGreaterThan(0);
  });
  it('the trio comes from the vanishing point and grows to its lane', () => {
    const a = trioAt('fresh', 0);
    const b = trioAt('fresh', 1);
    expect(a.x).toBe(0);
    expect(a.s).toBeLessThan(0.2);
    expect(b.x).toBeCloseTo(laneX('fresh'));
    expect(b.s).toBeCloseTo(1);
    expect(b.y).toBeGreaterThan(a.y);
  });
  it('round 2 of the polish: head-on from the far end of the road, along its perspective (no drop from above)', () => {
    const a = trioAt('trend', 0);
    expect(a.y).toBeCloseTo(TRIP_VANISH_Y);
    // every point lies on the line from the vanishing point to its arrival (the lane line of the painted road)
    for (const p of [0.2, 0.5, 0.8]) {
      const m = trioAt('trend', p);
      expect(m.x / laneX('trend')).toBeCloseTo((m.y - TRIP_VANISH_Y) / (0.6 - TRIP_VANISH_Y), 1);
    }
    // depth at one speed: slow far off, fast near
    const d1 = trioAt('fresh', 0.5).s - trioAt('fresh', 0.4).s;
    const d2 = trioAt('fresh', 1).s - trioAt('fresh', 0.9).s;
    expect(d2).toBeGreaterThan(d1 * 3);
  });
  it('a new chapter every 5 picks, going round', () => {
    expect([0, 4, 5, 9, 10, 15].map((p) => chapterOf(p, 3))).toEqual([0, 0, 1, 1, 2, 0]);
  });
  it('only stored works are kept or hidden on the server', () => {
    expect(isStoredWork('3f2b8f0e-1c2d-4e5f-8a9b-0c1d2e3f4a5b')).toBe(true);
    expect(isStoredWork('cast-kimorin-1')).toBe(false);
  });
  it('the words read aloud', () => {
    expect(tripSpoken(w({ title: '夜の峡谷' }))).toBe('「夜の峡谷」。あおさんの作品。');
    expect(tripSpoken(w())).toBe('あおさんの作品。');
  });
  it('Mars: three chapters of its own loops, no climb at another speed, the ムーフォー', () => {
    const m = TRIP_PLANETS.mars!;
    expect(m.chapters.map((c) => c.id)).toEqual(['canyon', 'mesa', 'cloud']);
    expect(m.chapters[0].loop).toMatch(/\/planets\/mars-trip\/loop-canyon\.mp4$/);
    expect(m.move).toBeUndefined();
    expect(m.iconName).toBe('ムーフォー');
  });
  it('a ムーフォー: the cast painted, a member an empty one of their colour with their chibi riding', () => {
    const cast = w({ author: { id: 'k', name: 'キモリン', rider: { colour: 'yellow', url: '/planets/mars-rider/cast-kimorin.webp' } } });
    expect(marsMufo(cast)).toBe('/planets/mars-trip/mufo/cast-kimorin.webp');
    expect(TRIP_PLANETS.mars!.iconRider!(cast)).toBeNull();
    const me = w({ author: { id: 'a', name: 'あお', colour: 'sky', chibi: '/c.webp', rider: { colour: 'sky', url: null } } });
    expect(marsMufo(me)).toBe('/planets/mars-trip/mufo/empty-sky.webp');
    expect(TRIP_PLANETS.mars!.iconRider!(me)).toBe('/c.webp');
  });
  it('Mars keeps into a hangar of slots', () => {
    expect(TRIP_PLANETS.mars?.mode).toBe('harvest');
    expect(TRIP_PLANETS.mars?.slotName).toBe('格納庫');
    expect(slotMarks(3, 8)).toEqual([true, true, true, false, false, false, false, false]);
  });
  it('one constant speed (client 2026-12-13): the loop at its rate, reduced motion a little slower, a small bank', () => {
    expect(tripRate(1, false)).toBe(1);
    expect(tripRate(1, true)).toBeLessThan(1);
    expect(TRIP_BANK_MAX).toBeLessThanOrEqual(6);
  });
});

describe('火星の neon course and the dome ムーフォー (client 2026-12-13)', () => {
  it('a hangar holding n of 8 starts that far along the course, never past the last clip', () => {
    expect(courseStart(0, 6)).toBe(0);
    expect(courseStart(4, 6)).toBe(3);
    expect(courseStart(7, 6)).toBe(5);
    expect(courseStart(12, 6)).toBe(5);
    expect(TRIP_PLANETS.mars!.course!.segs).toHaveLength(6);
    expect(TRIP_PLANETS.mars!.course!.segs.filter((s) => s.cut)).toHaveLength(1);
  });
  it('the dome rides the member’s own cut-out chibi (the cast: their sample chibi); a face photo alone: the flat icon', () => {
    const d = TRIP_PLANETS.mars!.dome!;
    expect(d.chibi(w({ author: { id: 'k', name: 'キモリン', rider: { colour: 'yellow', url: '/planets/mars-rider/cast-kimorin.webp' } } }))).toBe('/planets/sample/chibi-kimorin.webp');
    expect(d.chibi(w({ author: { id: 'a', name: 'あお', colour: 'sky', chibi: '/c.webp', rider: { colour: 'sky', url: null } } }))).toBe('/c.webp');
    expect(d.chibi(w({ author: { id: 'b', name: 'そら', pic: '/face.jpg' } }))).toBeNull();
    expect(d.tint(w({ author: { id: 'a', name: 'あお', colour: 'sky', rider: { colour: 'sky', url: null } } }))).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});
