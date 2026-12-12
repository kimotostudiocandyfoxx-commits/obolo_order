import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HomeWork } from '@obolo/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { DIGEST_S, _resetDigests, digestOf, digestTime, fallbackDigest, findDigest, knownDigest } from './marsDigest';
import { RMS_STEP_S } from './mercuryHook';
import {
  BOARD_H,
  BOARD_W,
  CHASE,
  MARS_SCREENS,
  MARS_SHOW_MODES,
  TOWER_KINDS,
  barsFor,
  boardAhead,
  boardsIn,
  dragAxes,
  nextBar,
  parkLot,
  stageLot,
  project,
  showFilms,
  spansIn,
  stepFlyer,
  stepOf,
  throughBoard,
  towersIn,
  trafficOf,
  trafficZ,
} from './marsShow';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });

const work = (id: string, url: string): HomeWork => ({ id, url, title: id, author: { id: 'a', name: 'a' } }) as unknown as HomeWork;
const person = (id: string, works: HomeWork[]): HomePerson => ({ id, name: id, rel: 'oshi', figure: null, sprite: '', face: null, works });

function track(dur: number, from: number, len: number): Float32Array {
  const n = Math.round(dur / RMS_STEP_S);
  const a = new Float32Array(n).fill(0.05);
  for (let i = Math.round(from / RMS_STEP_S); i < Math.round((from + len) / RMS_STEP_S) && i < n; i++) a[i] = 0.6;
  return a;
}

describe('the digest', () => {
  beforeEach(() => {
    store.clear();
    _resetDigests();
  });
  it('the loudest stretch, starting on its hit', () => {
    expect(findDigest(track(200, 120, 9))).toBeCloseTo(120, 0);
  });
  it('~30 % in when nothing is known, never past the last DIGEST_S, 0 for a tiny film', () => {
    expect(fallbackDigest(100)).toBe(30);
    expect(fallbackDigest(9)).toBe(0);
    expect(fallbackDigest(null)).toBe(0);
    expect(fallbackDigest(10)).toBeLessThanOrEqual(10 - DIGEST_S);
    // too short to look for a loud part: the fallback for its length
    expect(findDigest(track(9, 2, 3))).toBe(fallbackDigest(9));
  });
  it('goes round, DIGEST_S long', () => {
    expect(digestTime(40, 3)).toBe(43);
    expect(digestTime(40, DIGEST_S + 1)).toBeCloseTo(41);
  });
  it('kept on this device; a failed listen falls back and keeps nothing', async () => {
    const ctx = { decodeAudioData: vi.fn(async () => { throw new Error('no'); }) } as unknown as BaseAudioContext;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    expect(await digestOf({ id: 'f1', url: '/f.mp4', seconds: 200 }, ctx)).toBe(60);
    expect(knownDigest('f1')).toBeNull();
    store.set('obolo.digest.f2', '12.50');
    expect(await digestOf({ id: 'f2', url: '/f.mp4', seconds: 200 }, ctx)).toBe(12.5);
    expect(await digestOf({ id: 'f3', url: null, seconds: 50 }, null)).toBe(15);
  });
  it('a listened film is found once and kept', async () => {
    const rate = 8000;
    const dur = 120;
    const ch = new Float32Array(rate * dur);
    for (let i = 70 * rate; i < 78 * rate; i++) ch[i] = Math.sin(i) * 0.8;
    const ctx = { decodeAudioData: vi.fn(async () => ({ numberOfChannels: 1, sampleRate: rate, duration: dur, getChannelData: () => ch })) } as unknown as BaseAudioContext;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    const at = await digestOf({ id: 'f9', url: '/f.mp4', seconds: dur }, ctx);
    expect(at).toBeGreaterThan(68);
    expect(at).toBeLessThan(72);
    expect(knownDigest('f9')).toBeCloseTo(at, 1);
    expect(store.get('obolo.digest.f9')).toBeTruthy();
  });
});

describe('the films', () => {
  it('pictures left out, two each at most, interleaved person by person', () => {
    const out = showFilms([person('a', [work('a1', '/a1.mp4'), work('ap', '/p.webp'), work('a2', '/a2.mp4'), work('a3', '/a3.mp4')]), person('b', [work('b1', '/b1.mp4')]), person('c', [work('cp', '/c.png')])]);
    expect(out.map((f) => f.work.id)).toEqual(['a1', 'b1', 'a2']);
  });
  it('the modes', () => {
    expect(MARS_SHOW_MODES.map((m) => m.id)).toEqual(['drive', 'chase']);
    expect(stepOf(0, -1, 4)).toBe(3);
    expect(stepOf(3, 1, 4)).toBe(0);
  });
});

describe('the pictures', () => {
  it('the frames\' screens are the ones measured when they were exported', () => {
    const measured = JSON.parse(readFileSync(join(__dirname, '../../public/planets/mars-show/screens.json'), 'utf8'));
    expect(MARS_SCREENS).toEqual(measured);
  });
});

describe('UFOチェイス', () => {
  it('the walls hold the disc; it keeps flying ahead', () => {
    let f = { x: 0, y: 0, vx: 0, vy: 0, z: 0 };
    for (let i = 0; i < 300; i++) f = stepFlyer(f, 1, -1, 1 / 60);
    expect(f.x).toBeLessThanOrEqual(1);
    expect(f.y).toBeGreaterThanOrEqual(-1);
    expect(f.x).toBeGreaterThan(0.9);
    expect(f.z).toBeCloseTo(CHASE.speed * 5, 3);
    // let go: it slows down
    const v0 = Math.hypot(f.vx, f.vy);
    for (let i = 0; i < 60; i++) f = stepFlyer(f, 0, 0, 1 / 60);
    expect(Math.hypot(f.vx, f.vy)).toBeLessThan(v0);
  });
  it('drag: up on the screen is up; a tiny offset is nothing', () => {
    expect(dragAxes(0, -200, 100)).toEqual({ x: 0, y: 1 });
    expect(dragAxes(3, 2, 100)).toEqual({ x: 0, y: 0 });
  });
  it('the projection: nearer is bigger, behind is nothing', () => {
    const a = project(1, 0, 2, { x: 0, y: 0 }, 400, 800)!;
    const b = project(1, 0, 8, { x: 0, y: 0 }, 400, 800)!;
    expect(a.s).toBeGreaterThan(b.s);
    expect(a.sx).toBeGreaterThan(b.sx);
    expect(project(0, 0, -1, { x: 0, y: 0 }, 400, 800)).toBeNull();
  });
  it('the same towers every time, both sides, beyond the walls', () => {
    const t1 = towersIn(10, 40);
    expect(towersIn(10, 40)).toEqual(t1);
    expect(t1.some((t) => t.side < 0) && t1.some((t) => t.side > 0)).toBe(true);
    expect(t1.every((t) => t.z >= 10 && t.z < 40 && t.out > 0 && t.pic >= 0 && t.pic < TOWER_KINDS)).toBe(true);
  });
  it('billboards inside the canyon, the films in turn; spans keep clear of them', () => {
    const b = boardsIn(0, CHASE.boardGap * 5, 3);
    expect(b.map((x) => x.film)).toEqual([0, 1, 2, 0]);
    expect(b.every((x) => Math.abs(x.x) + BOARD_W / 2 < 1.3 && Math.abs(x.y) < 1)).toBe(true);
    for (const s of spansIn(0, 400)) for (const x of boardsIn(0, 400, 3)) expect(Math.abs(s.z - x.z)).toBeGreaterThanOrEqual(4);
    expect(boardsIn(0, 100, 0)).toEqual([]);
    expect(boardAhead(1, 3)?.n).toBe(1);
  });
  it('through a billboard only when the disc crosses it inside its screen', () => {
    const b = boardsIn(0, 30, 2)[0];
    expect(throughBoard(b.z - 0.2, { x: b.x, y: b.y, vx: 0, vy: 0, z: b.z + 0.1 }, b)).toBe(true);
    expect(throughBoard(b.z - 0.2, { x: b.x + BOARD_W, y: b.y, vx: 0, vy: 0, z: b.z + 0.1 }, b)).toBe(false);
    // the film look's hero sign is twice the size, and so is what counts
    expect(throughBoard(b.z - 0.2, { x: b.x + BOARD_W, y: b.y, vx: 0, vy: 0, z: b.z + 0.1 }, b, 2)).toBe(true);
    expect(throughBoard(b.z - 0.2, { x: b.x, y: b.y + BOARD_H * 2, vx: 0, vy: 0, z: b.z + 0.1 }, b)).toBe(false);
    expect(throughBoard(b.z + 0.1, { x: b.x, y: b.y, vx: 0, vy: 0, z: b.z + 0.3 }, b)).toBe(false);
  });
  it('traffic stays ahead of you (it wraps round once passed)', () => {
    const tr = trafficOf(6);
    for (const c of tr) for (const t of [0, 5, 60]) {
      const z = trafficZ(c, t, t * CHASE.speed);
      expect(z).toBeGreaterThanOrEqual(t * CHASE.speed - 2);
      expect(z).toBeLessThan(t * CHASE.speed - 2 + CHASE.far * 1.1);
    }
  });
});

describe('空のドライブインシアター', () => {
  it('turns of whole bars near 7 s; the next bar line', () => {
    expect(barsFor(148)).toBe(4);
    expect(barsFor(120)).toBe(4);
    expect(nextBar(0.5, 1, 120)).toBe(1);
    expect(nextBar(1.1, 1, 120)).toBeCloseTo(3);
    expect(nextBar(3, 1, 120)).toBeCloseTo(3);
  });
  it('yours front and centre, the rest in rows behind, never on top of yours', () => {
    const lot = parkLot(['a', 'b', 'me', 'c', 'd', 'e', 'f', 'g'], 'me');
    expect(lot[0]).toMatchObject({ id: 'me', mine: true, x: 0.5 });
    expect(lot.filter((p) => p.mine)).toHaveLength(1);
    const front = lot.filter((p) => !p.mine && p.y === lot[1].y);
    for (const p of front) expect(Math.abs(p.x - 0.5)).toBeGreaterThan(0.15 + p.size / 2 - 0.05);
    expect(parkLot(Array.from({ length: 40 }, (_, i) => `p${i}`), null)).toHaveLength(14);
  });
  it('the drive-in stage: the featured maker front and centre and biggest, at most five riders, deeper ones smaller', () => {
    const order = ['a', 'b', 'me', 'c', 'd', 'e', 'f', 'g'];
    const lot = stageLot(order, 'c', 'me');
    expect(lot[0]).toMatchObject({ id: 'c', x: 0.5, y: 1 });
    expect(lot.length).toBeLessThanOrEqual(5);
    for (const p of lot.slice(1)) expect(p.size).toBeLessThan(lot[0].size);
    expect(new Set(lot.map((p) => p.id)).size).toBe(lot.length);
    // the next maker and yours are always among them
    expect(lot.map((p) => p.id)).toContain('d');
    expect(lot.find((p) => p.id === 'me')?.mine).toBe(true);
    // far riders smaller than near ones
    const near = lot.filter((p) => p.y > 0.6 && p.id !== 'c');
    const far = lot.filter((p) => p.y < 0.6);
    for (const a of far) for (const b of near) expect(a.size).toBeLessThan(b.size);
    // yours featured: still one rider each
    expect(stageLot(order, 'me', 'me')[0]).toMatchObject({ id: 'me', mine: true });
    expect(stageLot(['solo'], 'solo', null)).toHaveLength(1);
  });
});
