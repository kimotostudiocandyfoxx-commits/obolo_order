import { describe, expect, it } from 'vitest';
import { coverBox, marsFilmOn, MARS_FILM_SCREEN, MARS_FILM_SIZE } from './marsFilm';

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
