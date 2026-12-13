import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import { chapterOf, easeSpeed, farRate, isStoredWork, laneX, readTripSpeed, setTripSpeed, slotMarks, trioAt, TRIP_BANK_MAX, TRIP_EASE_S, TRIP_PLANETS, TRIP_SPEEDS, tripSpeedTarget, tripSpoken } from './trip';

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
  it('Mars keeps into a hangar of slots', () => {
    expect(TRIP_PLANETS.mars?.mode).toBe('harvest');
    expect(TRIP_PLANETS.mars?.slotName).toBe('格納庫');
    expect(slotMarks(3, 8)).toEqual([true, true, true, false, false, false, false, false]);
  });
  it('speed: lean in as the trio comes, slow while open, a boost on a new chapter; reduced motion steady', () => {
    expect(tripSpeedTarget('fly', 0.2, false)).toBe(1);
    expect(tripSpeedTarget('fly', 0.8, false)).toBeGreaterThan(1);
    expect(tripSpeedTarget('open', 0, false)).toBeLessThan(1);
    expect(tripSpeedTarget('move', 0, false)).toBeGreaterThan(tripSpeedTarget('fly', 0.8, false));
    for (const p of ['fly', 'open', 'move'] as const) expect(tripSpeedTarget(p, 0.9, true)).toBe(0.8);
  });
  it('speed eases, never jumps: about there after TRIP_EASE_S', () => {
    let v = 1;
    v = easeSpeed(v, 2, 0.016);
    expect(v).toBeGreaterThan(1);
    expect(v).toBeLessThan(1.1);
    let w = 1;
    for (let t = 0; t < TRIP_EASE_S; t += 0.016) w = easeSpeed(w, 2, 0.016);
    expect(w).toBeGreaterThan(1.9);
  });
  it('the far loop takes only a little of the rhythm, within what a video can play', () => {
    expect(farRate(1.15, 1)).toBeCloseTo(1.15);
    expect(farRate(1.15, 1.6)).toBeLessThan(1.15 * 1.6);
    expect(farRate(1.15, 0.1)).toBeGreaterThanOrEqual(0.5);
    expect(TRIP_BANK_MAX).toBeLessThanOrEqual(6);
  });
  it("the tester's speed: presets, clamped, ふつう by default", () => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    expect(readTripSpeed()).toBe(1);
    setTripSpeed(3);
    expect(readTripSpeed()).toBe(1.8);
    setTripSpeed(0.75);
    expect(readTripSpeed()).toBe(0.75);
    expect(TRIP_SPEEDS.map((x) => x.ja)).toEqual(['ゆったり', 'ふつう', 'はやい']);
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(readTripSpeed()).toBe(1); // no storage: ふつう
  });
});
