import { describe, expect, it } from 'vitest';
import { coverBox, depthOf, heroPace, marsFilmOn, marsLoopMove, MARS_FILM_SCREEN, MARS_FILM_SIZE, MARS_LOOP_GRADE, MARS_LOOP_LEVELS } from './marsFilm';

describe('marsFilmOn', () => {
  it('is off by default (production)', () => {
    expect(marsFilmOn('', null, undefined)).toBe(false);
    expect(marsFilmOn('?x=1', null, '')).toBe(false);
  });
  it('the build can turn it on', () => expect(marsFilmOn('', null, 'on')).toBe(true));
  it("a tester's own toggle wins over the build", () => {
    expect(marsFilmOn('', '1', undefined)).toBe(true);
    expect(marsFilmOn('', '0', 'on')).toBe(false);
  });
  it('a link wins over everything', () => {
    expect(marsFilmOn('?marsfilm=1', '0', undefined)).toBe(true);
    expect(marsFilmOn('?marsfilm=0', '1', 'on')).toBe(false);
  });
});

describe('coverBox', () => {
  it('a picture the same shape as the view: the box in px', () => {
    expect(coverBox([0.25, 0.1, 0.5, 0.2], [1000, 2000], 500, 1000)).toEqual({ l: 125, t: 100, w: 250, h: 200 });
  });
  it('a wider view crops the top and bottom, centred', () => {
    const b = coverBox([0, 0.5, 1, 0.1], [1000, 1000], 400, 200);
    expect(b.w).toBe(400);
    expect(b.t).toBeCloseTo(-100 + 200);
  });
  it('the screens sit inside their pictures', () => {
    for (const k of ['drive', 'driveWide'] as const) {
      const [l, t, w, h] = MARS_FILM_SCREEN[k];
      expect(l).toBeGreaterThanOrEqual(0);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(l + w).toBeLessThanOrEqual(1);
      expect(t + h).toBeLessThanOrEqual(1);
      expect(MARS_FILM_SIZE[k][0]).toBeGreaterThan(0);
    }
  });
});

describe('marsLoopMove (the chase as height loops)', () => {
  it('three heights, low to high', () => expect(MARS_LOOP_LEVELS.map((l) => l.id)).toEqual(['low', 'mid', 'high']));
  it('one height at a time: up climbs, down plays the reversed climb', () => {
    expect(marsLoopMove(0, 1)).toEqual({ src: '/planets/mars-film/move-low-mid.mp4', next: 1 });
    expect(marsLoopMove(0, 2)).toEqual({ src: '/planets/mars-film/move-low-mid.mp4', next: 1 });
    expect(marsLoopMove(2, 1)).toEqual({ src: '/planets/mars-film/move-mid-high-down.mp4', next: 1 });
    expect(marsLoopMove(1, 0)).toEqual({ src: '/planets/mars-film/move-low-mid-down.mp4', next: 0 });
  });
  it('nothing past the ends or to the same height', () => {
    expect(marsLoopMove(1, 1)).toBeNull();
    expect(marsLoopMove(2, 3)).toBeNull();
    expect(marsLoopMove(0, -1)).toBeNull();
  });
});

describe('the overlays lit as if in the loops (client 2026-12-12)', () => {
  it('every height has its light', () => {
    for (const l of MARS_LOOP_LEVELS) {
      const g = MARS_LOOP_GRADE[l.id];
      expect(g.shadeK).toBeGreaterThan(0);
      expect(g.shadeK).toBeLessThan(0.5);
      expect(g.streak.split(',')).toHaveLength(3);
    }
  });
  it('the hero fly-by eases down near the billboard and back to full once passed', () => {
    expect(heroPace(null)).toBe(1);
    expect(heroPace(20)).toBe(1);
    expect(heroPace(-1)).toBe(1);
    expect(heroPace(7)).toBeLessThan(1);
    expect(heroPace(7)).toBeGreaterThan(heroPace(3.5));
    for (let d = 0.1; d < 11; d += 0.3) expect(heroPace(d)).toBeGreaterThanOrEqual(0.6);
  });
  it('far is soft and a little smaller, near is sharp', () => {
    expect(depthOf(5)).toEqual({ soft: 0, size: 1 });
    expect(depthOf(40).soft).toBe(1);
    expect(depthOf(40).size).toBeCloseTo(0.88);
    expect(depthOf(20).soft).toBeGreaterThan(0);
    expect(depthOf(20).soft).toBeLessThan(1);
  });
});
