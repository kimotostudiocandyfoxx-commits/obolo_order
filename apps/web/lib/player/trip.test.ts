import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import { chapterOf, isStoredWork, laneX, trioAt, TRIP_PLANETS, tripSpoken } from './trip';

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
  it('Mars: three chapters, the climb between them, the ムーフォー', () => {
    const m = TRIP_PLANETS.mars!;
    expect(m.chapters.map((c) => c.id)).toEqual(['low', 'mid', 'high']);
    expect(m.move!(0, 1)).toMatch(/move-low-mid\.mp4$/);
    expect(m.move!(2, 0)).toBeNull();
    expect(m.iconName).toBe('ムーフォー');
  });
});
