import { describe, expect, it, beforeEach, vi } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import {
  BOAT_MAX,
  CROSSFADE_S,
  DOCK_S,
  HOOK_FAR,
  HOOK_NEAR,
  ISLE_SIZE,
  LATER_KEY,
  PIER_END,
  crossAt,
  dockTimer,
  dragSteer,
  hookGain,
  ISLE_LAND,
  isleBaseOf,
  keepOffIsles,
  layIsles,
  loadLater,
  nearestIsle,
  paradeBoatAt,
  paradeStep,
  seaRadius,
  showSongs,
  stepBoat,
  toggleLater,
} from './mercuryShow';

// a small localStorage for node (the tests run without a browser)
const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });


const work = (id: string, url: string): HomeWork => ({ id, url, title: id, author: { id: 'a', name: 'a' } }) as unknown as HomeWork;
const person = (id: string, rel: HomePerson['rel'], works: HomeWork[]): HomePerson => ({ id, name: id, rel, figure: null, sprite: '', face: null, works });

describe('showSongs', () => {
  it('each person with a song once, their newest song; pictures and your own boat left out', () => {
    const out = showSongs([
      person('me', 'own', [work('m1', '/a.mp3')]),
      person('p1', 'oshi', [work('pic', '/x.webp'), work('s1', '/s1.mp3'), work('s2', '/s2.mp3')]),
      person('p2', 'stranger', [work('pic2', '/y.png')]),
      person('p1', 'oshi', [work('s3', '/s3.mp3')]),
      person('p3', 'dachi', [work('s4', 'https://media.example/s4.m4a?x=1')]),
    ]);
    expect(out.map((s) => [s.person.id, s.work.id])).toEqual([
      ['p1', 's1'],
      ['p3', 's4'],
    ]);
  });
});

describe('the parade', () => {
  it('crosses CROSSFADE_S before the end, never before half a short song, not without a length', () => {
    expect(crossAt(180)).toBe(180 - CROSSFADE_S);
    expect(crossAt(12)).toBe(6);
    expect(crossAt(null)).toBeNull();
    expect(crossAt(0)).toBeNull();
  });
  it('goes round both ways', () => {
    expect(paradeStep(2, 1, 3)).toBe(0);
    expect(paradeStep(0, -1, 3)).toBe(2);
    expect(paradeStep(0, 1, 0)).toBe(0);
  });
  it('a boat eases in to the middle and away past it', () => {
    expect(paradeBoatAt(0, null)).toBe(0);
    expect(paradeBoatAt(100, null)).toBe(1);
    expect(paradeBoatAt(3, null)).toBeGreaterThan(0.5);
    expect(paradeBoatAt(100, 100)).toBe(2);
    expect(paradeBoatAt(100, 1)).toBeGreaterThan(1);
  });
});

describe('the islands', () => {
  const people = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  const isles = layIsles(people);
  it('never overlap (a boat fits between them) and stay put for the same order', () => {
    for (let i = 0; i < isles.length; i++)
      for (let j = i + 1; j < isles.length; j++) expect(Math.hypot(isles[i].x - isles[j].x, isles[i].y - isles[j].y)).toBeGreaterThan(ISLE_SIZE * 0.95);
    expect(layIsles(people)).toEqual(isles);
  });
  it('keep clear of the lighthouse and the start', () => {
    for (const s of isles) expect(Math.hypot(s.x, s.y)).toBeGreaterThan(ISLE_SIZE);
  });
  it('a member keeps their island base; the boat is moored at its pier', () => {
    expect(isleBaseOf('p3')).toBe(isleBaseOf('p3'));
    for (const s of isles) {
      const pe = PIER_END[s.base];
      expect(s.dock.x - s.x).toBe(Math.round((pe.x - 0.5) * ISLE_SIZE));
      expect(s.flip).toBe(pe.x < 0.5);
    }
    expect(new Set(isles.map((s) => s.base)).size).toBe(3);
  });
  it('the sea reaches past the farthest island', () => {
    const r = seaRadius(isles);
    for (const s of isles) expect(Math.hypot(s.x, s.y)).toBeLessThan(r);
  });
  it('finds the nearest', () => {
    const n = nearestIsle(isles[5].x + 10, isles[5].y, isles);
    expect(n?.isle.id).toBe('p5');
    expect(n?.dist).toBeCloseTo(10);
    expect(nearestIsle(0, 0, [])).toBeNull();
  });
});

describe('the hook by distance', () => {
  it('full near, silent far, falling in between', () => {
    expect(hookGain(0)).toBe(1);
    expect(hookGain(HOOK_NEAR)).toBe(1);
    expect(hookGain(HOOK_FAR)).toBe(0);
    const mid = hookGain((HOOK_NEAR + HOOK_FAR) / 2);
    expect(mid).toBeCloseTo(0.5);
    expect(hookGain(HOOK_NEAR + 50)).toBeGreaterThan(mid);
  });
});

describe('sailing', () => {
  it('speeds up towards the steering, up to the top speed', () => {
    let b = { x: 0, y: 0, vx: 0, vy: 0, right: false };
    for (let i = 0; i < 300; i++) b = stepBoat(b, 1, 0, 1 / 60, i / 60, 1e6);
    expect(b.vx).toBeGreaterThan(BOAT_MAX * 0.9);
    expect(Math.hypot(b.vx, b.vy)).toBeLessThanOrEqual(BOAT_MAX + 1e-6);
    expect(b.right).toBe(true);
    expect(b.x).toBeGreaterThan(500);
  });
  it('a diagonal is no faster than straight', () => {
    const s = stepBoat({ x: 0, y: 0, vx: 0, vy: 0, right: true }, 1, 1, 0.1, 0, 1e6);
    const t = stepBoat({ x: 0, y: 0, vx: 0, vy: 0, right: true }, 1, 0, 0.1, 0, 1e6);
    expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(Math.hypot(t.vx, t.vy), 5);
  });
  it('slows down on its own', () => {
    let b = { x: 0, y: 0, vx: 300, vy: 0, right: true };
    for (let i = 0; i < 300; i++) b = stepBoat(b, 0, 0, 1 / 60, 0, 1e6);
    expect(Math.abs(b.vx)).toBeLessThan(5);
  });
  it('is turned back softly at the sea edge', () => {
    let b = { x: 1200, y: 0, vx: 400, vy: 0, right: true };
    for (let i = 0; i < 600; i++) b = stepBoat(b, 1, 0, 1 / 60, i / 60, 1000);
    expect(Math.hypot(b.x, b.y)).toBeLessThan(1150);
  });
  it('sails around an island, never through it', () => {
    const isle = { x: 0, y: 0 };
    const b = keepOffIsles({ x: 10, y: 0, vx: -300, vy: 50, right: false }, [isle]);
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(ISLE_SIZE * ISLE_LAND);
    expect(b.vx).toBeCloseTo(0);
    expect(b.vy).toBe(50);
    const away = { x: 1000, y: 0, vx: 5, vy: 0, right: true };
    expect(keepOffIsles(away, [isle])).toEqual(away);
  });
  it('drag steering: nothing at the boat, full far off, towards the finger', () => {
    expect(dragSteer(5, 5)).toEqual({ x: 0, y: 0 });
    expect(dragSteer(400, 0).x).toBeCloseTo(1);
    const h = dragSteer(0, -77);
    expect(h.y).toBeLessThan(0);
    expect(Math.abs(h.y)).toBeLessThan(1);
  });
  it('docking needs to be near and slow for a moment', () => {
    let d = 0;
    for (let i = 0; i < 70; i++) d = dockTimer(d, 100, 20, 1 / 60);
    expect(d).toBeGreaterThanOrEqual(DOCK_S);
    expect(dockTimer(d, 100, 200, 1 / 60)).toBe(0);
    expect(dockTimer(d, 900, 0, 1 / 60)).toBe(0);
  });
});

describe('あとで聞く', () => {
  beforeEach(() => localStorage.removeItem(LATER_KEY));
  it('toggles and is kept on this device', () => {
    expect(loadLater()).toEqual([]);
    let l = toggleLater([], 'w1');
    l = toggleLater(l, 'w2');
    expect(loadLater()).toEqual(['w2', 'w1']);
    l = toggleLater(l, 'w1');
    expect(l).toEqual(['w2']);
    expect(loadLater()).toEqual(['w2']);
  });
  it('a broken entry reads as empty', () => {
    localStorage.setItem(LATER_KEY, '{nope');
    expect(loadLater()).toEqual([]);
  });
});
