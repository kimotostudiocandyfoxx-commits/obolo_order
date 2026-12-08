import { describe, expect, it } from 'vitest';
import { gameDocument } from '@obolo/shared';
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { DEMO_JS, DEMO_MARK, demoDocument } from './gameDemo';
import {
  AQUA,
  CABINET_BOX,
  DIVE,
  NEPTUNE_SHOW_MODES,
  NEPTUNE_SHOW_PIC,
  SCREEN_UP,
  aquaLayout,
  aquaZoom,
  cabinetSpots,
  darkAt,
  depthMeters,
  diveWorldW,
  dockPoint,
  dockStep,
  nearestSpot,
  showCabinets,
  sonarHits,
  steerToward,
  stepSub,
  swimPose,
  waterAt,
  wrapDx,
  zoneAt,
  type Sub,
} from './neptuneShow';

const work = (id: string): HomeWork => ({ id, kind: 'game', author: { id: 'a', name: 'A' }, rel: 'stranger', text: '', title: id, url: null, flownAt: '2026-12-07T00:00:00Z' }) as unknown as HomeWork;
const person = (id: string, n: number): HomePerson => ({ id, name: id, rel: 'stranger', figure: null, sprite: '', face: null, works: Array.from({ length: n }, (_, i) => work(`${id}-${i}`)) });

describe('海王星のショー', () => {
  it('two modes: watch and play', () => {
    expect(NEPTUNE_SHOW_MODES.map((m) => m.id)).toEqual(['aquarium', 'dive']);
    expect(NEPTUNE_SHOW_MODES.map((m) => m.sub)).toEqual(['見て楽しむ', '動かして遊ぶ']);
    expect(NEPTUNE_SHOW_PIC.cabinets).toHaveLength(3);
    expect(CABINET_BOX).toHaveLength(3);
  });

  it('the cabinets: one game a person first, in the home order, no one twice, cabinet pictures in turn', () => {
    const cs = showCabinets([person('a', 2), person('b', 1), person('a', 3), person('c', 0), person('d', 1)]);
    expect(cs.map((c) => c.work.id)).toEqual(['a-0', 'b-0', 'd-0']);
    expect(cs.map((c) => c.art)).toEqual([0, 1, 2]);
    expect(showCabinets(Array.from({ length: 30 }, (_, i) => person(`p${i}`, 1)))).toHaveLength(14);
  });

  it('a cabinet swims in from the right, rests in the middle, swims off to the left', () => {
    expect(swimPose('enter', 0, 0).x).toBeGreaterThan(1.2);
    expect(swimPose('enter', 1, 0).x).toBeCloseTo(0.5, 2);
    expect(Math.abs(swimPose('stay', 0.5, 3).x - 0.5)).toBeLessThan(0.02);
    expect(swimPose('leave', 1, 0).x).toBeLessThan(-0.3);
    // the next one comes in after the last one has turned to go: they never cross in the middle
    const leaving = swimPose('leave', AQUA.gap / AQUA.leave + 0.2, 0).x;
    const coming = swimPose('enter', 0.2 / AQUA.enter, 0).x;
    expect(coming - leaving).toBeGreaterThan(0.6);
  });

  it('the camera leans in to the screen once the cabinet has stopped, and out as it goes', () => {
    for (const [W, H] of [
      [390, 844],
      [844, 390],
      [1280, 800],
      [820, 1180],
    ]) {
      const L = aquaLayout(W, H, CABINET_BOX[0]);
      expect(L.w).toBeLessThanOrEqual(W);
      expect(L.h).toBeLessThanOrEqual(H);
      expect(L.zoom).toBeGreaterThanOrEqual(1);
      expect(L.zoom).toBeLessThanOrEqual(2.4);
      // its screen, leaned in, fits the window
      expect(CABINET_BOX[0].screen[3] * L.h * L.zoom).toBeLessThan(H * 0.5);
    }
    expect(aquaZoom('enter', 1, 2)).toBe(1);
    expect(aquaZoom('stay', 0, 2)).toBe(1);
    expect(aquaZoom('stay', AQUA.zoomIn, 2)).toBe(2);
    expect(aquaZoom('leave', AQUA.zoomOut, 2)).toBe(1);
  });

  it('the world wraps round sideways', () => {
    expect(wrapDx(10, 20, 100)).toBe(10);
    expect(wrapDx(95, 5, 100)).toBe(10);
    expect(wrapDx(5, 95, 100)).toBe(-10);
    expect(diveWorldW(1)).toBe(180);
    expect(diveWorldW(10)).toBe(400);
  });

  it('the submarine: eases into speed, never too fast, glides on, stays in the sea', () => {
    let s: Sub = { x: 0, y: 10, vx: 0, vy: 0, face: 1 };
    s = stepSub(s, 1, 0, 1 / 60);
    expect(s.vx).toBeGreaterThan(0);
    expect(s.vx).toBeLessThan(1);
    for (let i = 0; i < 600; i++) s = stepSub(s, 1, 1, 1 / 60);
    expect(Math.hypot(s.vx, s.vy)).toBeLessThanOrEqual(DIVE.maxV + 1e-9);
    const v0 = s.vx;
    s = stepSub(s, 0, 0, 1 / 60);
    expect(s.vx).toBeGreaterThan(v0 * 0.9);
    for (let i = 0; i < 3000; i++) s = stepSub(s, 0, 1, 1 / 60);
    expect(s.y).toBeLessThanOrEqual(DIVE.floor - 3);
    for (let i = 0; i < 3000; i++) s = stepSub(s, -1, -1, 1 / 60);
    expect(s.y).toBeGreaterThanOrEqual(2);
    expect(s.face).toBe(-1);
  });

  it('steering towards the finger: nothing in the dead zone, full beyond reach', () => {
    expect(steerToward(1, 1, 100)).toEqual({ ax: 0, ay: 0 });
    const f = steerToward(300, 0, 100);
    expect(f.ax).toBeCloseTo(1);
    const h = steerToward(0, 50, 100);
    expect(h.ay).toBeCloseTo(0.5);
  });

  it('the cabinets stand spread round the world; every third on a ledge in the twilight', () => {
    const W = diveWorldW(9);
    const sp = cabinetSpots(9, W);
    expect(sp).toHaveLength(9);
    expect(sp.filter((s) => s.ledge)).toHaveLength(3);
    for (const s of sp) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(W);
      if (s.ledge) expect(zoneAt(s.y - SCREEN_UP)).not.toBe('sunlit');
      else expect(s.y).toBe(DIVE.floor);
    }
    expect(cabinetSpots(2, 180).some((s) => s.ledge)).toBe(false);
  });

  it('deeper is darker and its water darker; the meter shows a deep sea', () => {
    expect(zoneAt(10)).toBe('sunlit');
    expect(zoneAt(DIVE.floor * 0.4)).toBe('twilight');
    expect(zoneAt(DIVE.floor)).toBe('abyss');
    expect(darkAt(0)).toBe(0);
    expect(darkAt(DIVE.floor)).toBeCloseTo(0.9);
    expect(darkAt(100)).toBeLessThan(darkAt(200));
    expect(waterAt(0)).not.toBe(waterAt(DIVE.floor));
    expect(depthMeters(DIVE.floor)).toBeGreaterThan(1000);
  });

  it('docking: beside the screen on your side, filling while close and slow, draining otherwise', () => {
    const spot = { x: 50, y: DIVE.floor, ledge: false };
    const left = dockPoint({ x: 30, y: DIVE.floor - SCREEN_UP }, spot, 200);
    expect(left.dx).toBeGreaterThan(0);
    expect(left.dx).toBeLessThan(20);
    const right = dockPoint({ x: 70, y: DIVE.floor - SCREEN_UP }, spot, 200);
    expect(right.dx).toBeLessThan(0);
    let p = 0;
    for (let i = 0; i < Math.ceil(DIVE.dockS * 60) + 1; i++) p = dockStep(p, 1, 1, 1 / 60);
    expect(p).toBe(1);
    expect(dockStep(0.5, 1, DIVE.dockMaxV + 1, 0.1)).toBeLessThan(0.5);
    expect(dockStep(0.5, DIVE.dockR + 1, 0, 0.1)).toBeLessThan(0.5);
  });

  it('the sonar finds the cabinets in reach, nearest first; the arrow points to the nearest anywhere', () => {
    const W = 400;
    const spots = [
      { x: 10, y: DIVE.floor, ledge: false },
      { x: 390, y: DIVE.floor, ledge: false },
      { x: 200, y: DIVE.floor, ledge: false },
    ];
    const sub = { x: 0, y: DIVE.floor - SCREEN_UP };
    const hits = sonarHits(sub, spots, W);
    expect(hits.map((h) => h.i)).toEqual([0, 1]);
    expect(nearestSpot(sub, spots, W)?.i).toBe(0);
    expect(nearestSpot(sub, spots, W, 0)?.i).toBe(1);
  });
});

describe('a game playing its own attract demo', () => {
  const g = { code: 'function game(G){return {update:function(){},draw:function(){}};}', title: 'テスト', howTo: 'タップ', tags: [] };
  it('the pretend player goes in before the game, in the fixed harness', () => {
    const doc = gameDocument(g);
    expect(doc).toContain(DEMO_MARK);
    const d = demoDocument(g)!;
    expect(d).toContain(DEMO_JS);
    expect(d.indexOf(DEMO_JS)).toBeLessThan(d.indexOf(DEMO_MARK));
    expect(d.length).toBe(doc.length + DEMO_JS.length);
  });
  it('it never reports a run ending, starts by itself and again after a run', () => {
    expect(DEMO_JS).toContain('if(t!=="over")');
    expect(DEMO_JS).toContain('G.state==="title"');
  });
  it('a run that ends starts again at once: no 「ゲームオーバー／スコア」 screen, nothing sent (client 2026-12-08)', () => {
    const sent: string[] = [];
    const later: (() => void)[] = [];
    const G: { state: string; W: number; H: number; over?: (t?: string) => void; win?: (t?: string) => void } = { state: 'play', W: 300, H: 400 };
    let starts = 0;
    const start = () => {
      starts++;
      G.state = 'play';
    };
    // the harness's own over / win, as craft.ts defines them before the pretend player goes in
    G.over = () => {
      if (G.state === 'play') G.state = 'over';
    };
    const run = new Function('G', 'I', 'send', 'start', 'setInterval', 'setTimeout', DEMO_JS);
    run(G, {}, (t: string) => sent.push(t), start, () => 0, (f: () => void) => later.push(f));
    G.over!('ゲームオーバー');
    expect(G.state).not.toBe('over');
    later.forEach((f) => f());
    expect(starts).toBe(1);
    expect(G.state).toBe('play');
    G.win!('クリア！');
    expect(G.state).not.toBe('won');
    expect(sent).toEqual([]);
  });
});
