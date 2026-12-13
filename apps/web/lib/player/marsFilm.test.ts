import { describe, expect, it } from 'vitest';
import { coverBox, depthOf, heroPace, marsFilmOn, marsLoopMove, mixGrade, MARS_FILM_SCREEN, MARS_FILM_SIZE, MARS_LOOP_GRADE, MARS_LOOP_LEVELS, trafficTurn, ufo3dOn, UFO3D_TINTS } from './marsFilm';

describe('marsFilmOn', () => {
  it('is on in 〔コスモス後〕 unless the link or this browser says off (client 2026-12-13)', () => {
    expect(marsFilmOn('', null, undefined, true)).toBe(true);
    expect(marsFilmOn('', '0', undefined, true)).toBe(false);
    expect(marsFilmOn('?marsfilm=0', null, undefined, true)).toBe(false);
    expect(marsFilmOn('', null, undefined, false)).toBe(false);
  });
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

describe('3D traffic (client 2026-12-13)', () => {
  it('is on unless the link says ?ufo3d=0', () => {
    expect(ufo3dOn('')).toBe(true);
    expect(ufo3dOn('?marsfilm=1')).toBe(true);
    expect(ufo3dOn('?marsfilm=1&ufo3d=0')).toBe(false);
    expect(ufo3dOn('?ufo3d=0')).toBe(false);
    expect(ufo3dOn('?ufo3d=01')).toBe(true);
  });
  it('the light blends between two heights', () => {
    const a = MARS_LOOP_GRADE.low;
    const b = MARS_LOOP_GRADE.high;
    expect(mixGrade(a, b, 0)).toEqual(a);
    expect(mixGrade(a, b, 1)).toEqual(b);
    const m = mixGrade(a, b, 0.5);
    expect(m.shadeK).toBeCloseTo((a.shadeK + b.shadeK) / 2);
    expect(m.shade).toMatch(/^#[0-9a-f]{6}$/);
    expect(m.shade).not.toBe(a.shade);
  });
  it('a UFO off to the right turns its side, one low down is seen more from above', () => {
    const mid = trafficTurn(0, 0.05, Math.PI / 2);
    const right = trafficTurn(0.4, 0.05, Math.PI / 2);
    expect(right.yaw).toBeGreaterThan(mid.yaw);
    expect(trafficTurn(0, 0.4, 0).pitch).toBeGreaterThan(trafficTurn(0, 0, 0).pitch);
    expect(trafficTurn(0, 5, 0).pitch).toBeLessThanOrEqual(0.62);
  });
  it('one tint per traffic lane, the first as painted', () => {
    expect(UFO3D_TINTS[0]).toBeNull();
    expect(UFO3D_TINTS.length).toBeGreaterThanOrEqual(3);
  });
});
