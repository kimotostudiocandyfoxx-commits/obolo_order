import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import { chapterOf, courseStart, isStoredWork, laneX, marsMufo, slotMarks, trioAt, TRIP_BANK_MAX, TRIP_PLANETS, tripRate, tripSpoken, TRIP_VANISH_Y, courseSegAt, courseSegFrac, TRIP_FIRST_AFTER_MOVING_MS, TRIP_T } from './trip';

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
  });
  it('round 3: ONE continuous shot played once to the plaza — its stretches marked in order, the plaza near its end', () => {
    const c = TRIP_PLANETS.mars!.course!;
    expect(c.film).toMatch(/\/course\/course\.mp4(\?v=[\w-]+)?$/);
    // plan A: the same film as HLS (1080p/720p) first, where the browser plays it
    expect(c.hls).toMatch(/\/course\/course\.m3u8(\?v=[\w-]+)?$/);
    expect(c.once).toBe(true);
    expect(c.duration).toBeGreaterThanOrEqual(24);
    expect(c.vp?.length).toBeGreaterThan(3);
    expect(c.segs.length).toBeGreaterThanOrEqual(3);
    expect(c.segs[0].at).toBe(0);
    for (let i = 1; i < c.segs.length; i++) expect(c.segs[i].at).toBeGreaterThan(c.segs[i - 1].at);
    expect(c.arrive).toBeGreaterThan(c.segs[c.segs.length - 1].at);
    expect(c.arrive).toBeLessThan(c.duration);
    expect(c.aspect).toBeLessThan(1);
    expect(c.segs[0].night).toBeFalsy();
    expect(c.segs[c.segs.length - 1].night).toBe(true);
  });
  it('the stretch at a film time, and how far through it', () => {
    const c = { duration: 30, segs: [{ at: 0 }, { at: 10 }, { at: 20 }] };
    expect(courseSegAt(c, 0)).toBe(0);
    expect(courseSegAt(c, 9.9)).toBe(0);
    expect(courseSegAt(c, 10)).toBe(1);
    expect(courseSegAt(c, 29)).toBe(2);
    expect(courseSegFrac(c, 15)).toBeCloseTo(0.5);
    expect(courseSegFrac(c, 25)).toBeCloseTo(0.5);
  });
  it('the first trio waits for the flight to be under way; an untouched card dissolves for a few seconds', () => {
    expect(TRIP_FIRST_AFTER_MOVING_MS).toBeGreaterThanOrEqual(2000);
    expect(TRIP_T.fadeMs).toBeGreaterThanOrEqual(3000);
  });
  it('the dome rides the member’s own cut-out chibi (the cast: their sample chibi); a face photo alone: the flat icon', () => {
    const d = TRIP_PLANETS.mars!.dome!;
    expect(d.chibi(w({ author: { id: 'k', name: 'キモリン', rider: { colour: 'yellow', url: '/planets/mars-rider/cast-kimorin.webp' } } }))).toBe('/planets/sample/chibi-kimorin.webp');
    expect(d.chibi(w({ author: { id: 'a', name: 'あお', colour: 'sky', chibi: '/c.webp', rider: { colour: 'sky', url: null } } }))).toBe('/c.webp');
    expect(d.chibi(w({ author: { id: 'b', name: 'そら', pic: '/face.jpg' } }))).toBeNull();
    expect(d.tint(w({ author: { id: 'a', name: 'あお', colour: 'sky', rider: { colour: 'sky', url: null } } }))).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});

describe('火星の旅 round 3 (client 2026-12-14, played on an iPad)', () => {
  it('the film covers the screen: on an iPad it is drawn taller than the screen, so its road end sits lower', async () => {
    const { filmFrame, filmToScreen } = await import('./trip');
    const phone = filmFrame({ w: 393, h: 852 }, 9 / 16, 1);
    expect(phone.h).toBeCloseTo(852);
    const ipad = filmFrame({ w: 820, h: 1180 }, 9 / 16, 1);
    expect(ipad.w).toBeCloseTo(820);
    expect(ipad.h).toBeGreaterThan(1180);
    // the same road end (60 % down the film) is lower on the iPad's screen than 60 % of its height
    expect(filmToScreen(ipad, 0.5, 0.6).y / 1180).toBeGreaterThan(0.6);
    expect(filmToScreen(phone, 0.5, 0.6).y / 852).toBeCloseTo(0.6);
  });
  it('there is room to slide for a lane on every screen (the camera zoom), never past the film edge', async () => {
    const { filmFrame, lanePanPx, TRIP_ZOOM } = await import('./trip');
    for (const box of [{ w: 375, h: 667 }, { w: 393, h: 852 }, { w: 820, h: 1180 }, { w: 1180, h: 820 }]) {
      const f = filmFrame(box, 9 / 16, TRIP_ZOOM);
      const pan = lanePanPx(box, f);
      expect(pan).toBeGreaterThan(10);
      expect(pan).toBeLessThanOrEqual((f.w - box.w) / 2);
    }
  });
  it('the trio come from the road end down the road toward you, never down out of the sky', async () => {
    const { trioPath } = await import('./trip');
    const box = { w: 820, h: 1180 };
    const vp = { x: 410, y: 800 };
    const meTop = 950;
    for (const l of ['trend', 'recommended', 'fresh'] as const) {
      const a = trioPath(l, 0, vp, box, meTop);
      expect(a.x).toBeCloseTo(vp.x);
      expect(a.y).toBeCloseTo(vp.y);
      let lastY = a.y;
      for (const p of [0.25, 0.5, 0.75, 1]) {
        const b = trioPath(l, p, vp, box, meTop);
        // never above the road's end, moving down toward you
        expect(b.y).toBeGreaterThanOrEqual(vp.y - 0.5);
        expect(b.y).toBeGreaterThanOrEqual(lastY - 0.5);
        lastY = b.y;
      }
      const end = trioPath(l, 1, vp, box, meTop);
      expect(end.y).toBeLessThan(meTop);
      expect(end.s).toBeCloseTo(1);
    }
    // its trail points back up toward the road's end: left lane leans right (toward the centre), right lane leans left
    expect(trioPath('trend', 0.8, vp, box, meTop).trail).toBeGreaterThan(0);
    expect(trioPath('fresh', 0.8, vp, box, meTop).trail).toBeLessThan(0);
    expect(Math.abs(trioPath('recommended', 0.8, vp, box, meTop).trail)).toBeLessThan(1);
  });
  it('the hologram sits in the sky between the top bar and the road end, never over the road', async () => {
    const { panelTop } = await import('./trip');
    for (const [vpY, h, bar] of [
      [800, 180, 100],
      [500, 150, 100],
      [640, 150, 96],
    ]) {
      const top = panelTop(vpY, h, bar);
      expect(top).toBeGreaterThanOrEqual(bar);
      expect(top + h).toBeLessThanOrEqual(vpY - 20);
    }
    // a band too small: at the top bar (never over the bar)
    expect(panelTop(220, 180, 100)).toBe(108);
  });
  it('one even beat: the next trio sets off a fixed gap after the last arrived', async () => {
    const { tripBeatMs, TRIP_GAP_MS } = await import('./trip');
    expect(tripBeatMs(3000)).toBe(3000 + TRIP_GAP_MS);
    expect(TRIP_GAP_MS).toBeGreaterThanOrEqual(1500);
    expect(TRIP_GAP_MS).toBeLessThanOrEqual(4000);
  });
  it('the road end measured on the film is followed (interpolated), else the stretch marks', async () => {
    const { courseVpAt } = await import('./trip');
    const c = { film: '', poster: '', duration: 10, arrive: 9, aspect: 9 / 16, segs: [{ at: 0, rim: '', glow: '', neon: [] }], vp: [[0, 0.5, 0.6], [10, 0.5, 0.7]] as const };
    expect(courseVpAt(c, 5)[1]).toBeCloseTo(0.65);
    expect(courseVpAt(c, 20)[1]).toBeCloseTo(0.7);
  });
});
