import { describe, expect, it } from 'vitest';
import { END_NEXT_MS, fitMedia, STAGE, visitLabel, WARP_LEAVE_MS, warpPath, type StagePlanet } from './stage';

const PLANETS: StagePlanet[] = ['mars', 'venus', 'neptune', 'pluto', 'jupiter', 'uranus', 'saturn', 'mercury'];

describe('client 2026-12-06 (step 2): the shared stage — each planet only says which look and words', () => {
  it('every planet has its warp shape, motes, air and words; Mars keeps the theater words exactly', () => {
    for (const p of PLANETS) {
      const s = STAGE[p];
      expect(s.shape, p).toBeTruthy();
      expect(s.next.startsWith('次の'), p).toBe(true);
      expect(s.kicker && s.soon && s.emptyKicker && s.emptySoon, p).toBeTruthy();
    }
    expect(STAGE.mars).toMatchObject({ shape: 'disc', motes: 'dust', ambience: 'theater', next: '次の作品', kicker: '上映中', soon: 'まもなく上映', emptyKicker: 'じゅんびちゅう', emptySoon: '次の作品をおたのしみに' });
    expect(END_NEXT_MS).toBe(5000);
    expect(WARP_LEAVE_MS).toBe(560);
  });

  it('the end card says 〔この人の〇〇へ〕 with the room of the planet (agreed room names)', () => {
    expect(visitLabel('mars')).toBe('この人のシアターへ');
    expect(visitLabel('venus')).toBe('この人のラジオ局へ');
    expect(visitLabel('neptune')).toBe('この人のゲームセンターへ');
    expect(visitLabel('pluto')).toBe('この人の図書館へ');
    expect(visitLabel('saturn')).toBe('この人のレコードへ');
    expect(visitLabel('mercury')).toBe('この人のアイランドへ');
  });

  it('off-ratio media fit inside the box, and only real bars get the blurred fill', () => {
    // a square film on an upright phone: full width, bars above and below
    expect(fitMedia(390, 844, 1024, 1024)).toEqual({ w: 390, h: 390, fill: true });
    // a 9:16 film on a 9:16 screen: no bars
    expect(fitMedia(360, 640, 1080, 1920).fill).toBe(false);
    // landscape iPad with a square picture
    const f = fitMedia(1366, 1024, 800, 800);
    expect(f.h).toBe(1024);
    expect(f.fill).toBe(true);
    expect(fitMedia(0, 0, 10, 10).fill).toBe(false);
  });

  it('the warp ends in the middle (a little low) on every phone shape, from where the figure was', () => {
    for (const [w, h] of [[375, 667], [393, 852], [430, 932], [360, 800], [412, 915], [360, 640], [673, 841], [820, 1180], [1024, 1366], [667, 375], [915, 412]]) {
      const p = warpPath({ x: 40, y: h * 0.6, w: 120, h: 180 }, 0.86, w, h);
      expect(p.cx).toBe(w / 2);
      expect(p.cy).toBeCloseTo(h * 0.55);
      // the figure's light point lands on the middle
      expect(40 + 60 + p.dx).toBeCloseTo(w / 2);
      expect(h * 0.6 + 180 * 0.86 + p.dy).toBeCloseTo(h * 0.55);
      // the light grows past the screen's corners
      expect(p.light / 2).toBeGreaterThan(Math.hypot(w, h) / 2);
    }
    // no figure: from the middle of the bottom
    expect(warpPath(null, 0.86, 390, 844).f).toEqual({ x: 115, y: 844 * 0.62, w: 160, h: 240 });
  });
  it('stage 3 (2026-12-14): every word on a stage is Japanese (no NOW SHOWING / ON AIR / COMING SOON)', () => {
    for (const [p, s] of Object.entries(STAGE)) for (const w of [s.kicker, s.soon, s.emptyKicker, s.emptySoon, s.next]) expect(w, `${p}: ${w}`).not.toMatch(/[A-Za-z]{2,}/);
  });
});
