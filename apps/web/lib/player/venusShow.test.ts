import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { HomeWork } from '@obolo/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { RMS_STEP_S } from './mercuryHook';
import { VENUS_BEATS } from './beatPool';
import { VENUS_DIGEST_S, _resetVenusDigests, fallbackVenusDigest, findVenusDigest, knownVenusDigest, livelyStart, sentenceStart, venusDigestOf } from './venusDigest';
import {
  DIAL,
  DIAL_SWEEP,
  FM_HI,
  FM_LO,
  SURF,
  VENUS_SHOW_MODES,
  VENUS_SHOW_PIC,
  angleOf,
  caught,
  dragSteer,
  freqAtAngle,
  freqOf,
  nearestStation,
  onBeat,
  pointerAngle,
  chunkPhrases,
  popWords,
  puffsIn,
  ribbonAhead,
  ribbonsIn,
  showStations,
  signalOf,
  stepOf,
  stepSurfer,
  surfProject,
  sweepAt,
} from './venusShow';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });

const work = (id: string): HomeWork => ({ id, url: `/${id}.mp3`, title: id, author: { id: 'a', name: 'a' } }) as unknown as HomeWork;
const person = (id: string, works: HomeWork[]): HomePerson => ({ id, name: id, rel: 'oshi', figure: null, sprite: '', face: null, works });

const N = (s: number) => Math.round(s / RMS_STEP_S);
/** a show: quiet, then talk (loud and moving) with short pauses between its sentences */
function talk(dur: number, from: number, len: number, pauses: number[] = []): Float32Array {
  const a = new Float32Array(N(dur)).fill(0.03);
  for (let i = N(from); i < N(from + len) && i < a.length; i++) a[i] = i % 2 ? 0.55 : 0.3;
  for (const p of pauses) a[N(p)] = 0.02;
  return a;
}

describe('the digest (10 s, lively, from a sentence start)', () => {
  beforeEach(() => {
    store.clear();
    _resetVenusDigests();
  });
  it('the lively stretch wins over a flat loud bed of the same loudness', () => {
    const a = new Float32Array(N(300)).fill(0.03);
    for (let i = N(40); i < N(80); i++) a[i] = 0.42; // flat music bed
    for (let i = N(200); i < N(220); i++) a[i] = i % 2 ? 0.55 : 0.3; // talk (mean ~0.42, moving)
    const at = livelyStart(a)!;
    expect(at).toBeGreaterThan(190);
    expect(at).toBeLessThan(215);
  });
  it('starts just after the pause before it (a sentence start), not mid-word', () => {
    const a = talk(300, 100, 150, [161, 170.25]);
    // the liveliest stretch: 160 … 176 (a laugh, a lively back-and-forth)
    for (let i = N(160); i < N(176); i++) if (a[i] > 0.1) a[i] = i % 2 ? 0.85 : 0.2;
    const at = findVenusDigest(a);
    expect(at).toBeGreaterThan(155);
    expect(at).toBeLessThan(172);
    // it begins right after a pause (the step before it is quiet)
    expect(a[Math.round(at / RMS_STEP_S + 0.5) - 1]).toBeLessThanOrEqual(0.03);
    expect(sentenceStart(a, 162.5)).toBeCloseTo(161.125, 1);
  });
  it('~25 % in when nothing is known; never past the last 10 s; 0 for a tiny show', () => {
    expect(fallbackVenusDigest(200)).toBe(50);
    expect(fallbackVenusDigest(12)).toBe(0);
    expect(fallbackVenusDigest(null)).toBe(0);
    expect(findVenusDigest(talk(9, 2, 3))).toBe(fallbackVenusDigest(9));
    const t = talk(40, 30, 10);
    expect(findVenusDigest(t)).toBeLessThanOrEqual(40 - VENUS_DIGEST_S);
  });
  it('is found once and kept on the device; a show with no sound falls back', async () => {
    expect(await venusDigestOf({ id: 'x', url: null, seconds: 120 }, null)).toBe(30);
    expect(knownVenusDigest('x')).toBeNull();
    store.set('obolo.vdigest.y', '42.50');
    expect(await venusDigestOf({ id: 'y', url: '/y.mp3' }, null)).toBe(42.5);
  });
});

describe('the stations', () => {
  it('one show per person by default, interleaved, each on its own frequency inside the band', () => {
    const s = showStations([person('a', [work('a1'), work('a2')]), person('b', [work('b1')]), person('a', [work('dup')])]);
    expect(s.map((x) => x.work.id)).toEqual(['a1', 'b1']);
    const two = showStations([person('a', [work('a1'), work('a2')]), person('b', [work('b1')])], 2);
    expect(two.map((x) => x.work.id)).toEqual(['a1', 'b1', 'a2']);
    for (const x of two) {
      expect(x.freq).toBeGreaterThan(FM_LO);
      expect(x.freq).toBeLessThan(FM_HI);
    }
    expect(new Set(two.map((x) => x.freq)).size).toBe(3);
    expect(freqOf(0, 1)).toBeCloseTo(87.6);
  });
  it('wraps', () => {
    expect(stepOf(0, -1, 3)).toBe(2);
    expect(stepOf(2, 1, 3)).toBe(0);
    expect(stepOf(0, 1, 0)).toBe(0);
  });
});

describe('the dial', () => {
  it('angle and frequency are each other\'s inverse across the sweep', () => {
    expect(angleOf(FM_LO)).toBeCloseTo(-DIAL_SWEEP);
    expect(angleOf(FM_HI)).toBeCloseTo(DIAL_SWEEP);
    for (const f of [80, 88.8, 101.3]) expect(freqAtAngle(angleOf(f))).toBeCloseTo(f);
    expect(freqAtAngle(10)).toBe(FM_HI);
  });
  it('a station is clear when tuned, static beyond the catch', () => {
    expect(signalOf(90, 90)).toBe(1);
    expect(signalOf(90 + DIAL.catch, 90)).toBeLessThan(1e-6);
    expect(signalOf(92, 90)).toBe(0);
    const mid = signalOf(90.2, 90);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(nearestStation(91, [80, 90, 100])).toBe(1);
    expect(nearestStation(91, [])).toBe(-1);
  });
  it('the needle sweeps from one station to the next and settles on it', () => {
    expect(sweepAt(80, 90, 0)).toBeCloseTo(80);
    expect(sweepAt(80, 90, 1)).toBeCloseTo(90);
    const mid = sweepAt(80, 90, 0.5);
    expect(mid).toBeGreaterThan(80);
    expect(mid).toBeLessThan(90.5);
  });
  it('a drag around the dial reads as the angle from straight up, clockwise', () => {
    expect(pointerAngle(0, -10, 0, 0)).toBeCloseTo(0);
    expect(pointerAngle(10, 0, 0, 0)).toBeCloseTo(Math.PI / 2);
    expect(pointerAngle(-10, 0, 0, 0)).toBeCloseTo(-Math.PI / 2);
  });
  it('the pop-in words: short phrases of the text, else the title', () => {
    expect(popWords('こんばんは。今日はね、雲の話！', 't')).toEqual(['こんばんは', '今日はね', '雲の話']);
    expect(popWords('', 'タイトル')).toEqual(['タイトル']);
    expect(popWords(null, '')).toEqual([]);
  });
  it('never cuts a long sentence in the middle of a word (stage 2 polish): whole phrases, no 「…」', () => {
    const long = 'ぼくの研究室ではまいにちだいはつめいが生まれているんだよ';
    const words = popWords(long, 't');
    expect(words.join('')).toBe(long);
    for (const w of words) {
      expect(w).not.toContain('…');
      expect([...w].length).toBeLessThanOrEqual(16);
    }
  });
});

describe('chunkPhrases', () => {
  it('keeps a single overlong phrase whole and joins short ones up to the limit', () => {
    expect(chunkPhrases('あいうえおかきくけこさしすせそたちつてと', 5).join('')).toBe('あいうえおかきくけこさしすせそたちつてと');
    expect(chunkPhrases('今日は 雲の 上で', 20)).toEqual(['今日は 雲の 上で']);
  });
});

describe('the cloud surf', () => {
  it('carves: the heading turns towards the steer smoothly and carries the board across', () => {
    let s = { x: 0, h: 0, z: 0 };
    s = stepSurfer(s, 1, 1 / 60);
    expect(s.h).toBeGreaterThan(0);
    expect(s.h).toBeLessThan(SURF.maxHeading * 0.2);
    for (let i = 0; i < 30; i++) s = stepSurfer(s, 1, 1 / 60);
    expect(s.h).toBeGreaterThan(SURF.maxHeading * 0.7);
    expect(s.x).toBeGreaterThan(0.15);
    expect(s.x).toBeLessThan(1);
    expect(s.z).toBeGreaterThan(0);
  });
  it('the edge of the sea turns it back', () => {
    let s = { x: 0.99, h: 0.8, z: 0 };
    s = stepSurfer(s, 1, 0.1);
    expect(s.x).toBeLessThanOrEqual(1);
    expect(s.h).toBeLessThan(0);
  });
  it('drag: where the finger is across the screen, with a dead middle', () => {
    expect(dragSteer(195, 390)).toBe(0);
    expect(dragSteer(390, 390)).toBe(1);
    expect(dragSteer(0, 390)).toBe(-1);
  });
  it('ribbons: one every gap, stations in turn, caught only near the bubble', () => {
    const rs = ribbonsIn(0, SURF.ribbonGap * 3.5, 2);
    expect(rs.map((r) => r.station)).toEqual([0, 1, 0]);
    for (const r of rs) expect(Math.abs(r.x)).toBeLessThanOrEqual(0.75);
    const r = rs[0];
    expect(caught(r.z - 0.1, { x: r.x + 0.1, h: 0, z: r.z + 0.05 }, r)).toBe(true);
    expect(caught(r.z - 0.1, { x: r.x + 0.6, h: 0, z: r.z + 0.05 }, r)).toBe(false);
    expect(caught(r.z + 0.1, { x: r.x, h: 0, z: r.z + 0.2 }, r)).toBe(false);
    expect(ribbonAhead(0, 2)?.n).toBe(1);
    expect(ribbonsIn(0, 100, 0)).toEqual([]);
  });
  it('the sea projects below the horizon, nearer is bigger and lower', () => {
    const a = surfProject(0, 0, 4, 0, 390, 844)!;
    const b = surfProject(0, 0, 20, 0, 390, 844)!;
    expect(a.sy).toBeGreaterThan(b.sy);
    expect(b.sy).toBeGreaterThan(844 * SURF.horizon);
    expect(a.s).toBeGreaterThan(b.s);
    expect(surfProject(0, 0, 0, 0, 390, 844)).toBeNull();
  });
  it('puffs stand outside the surfable sea, the same every time', () => {
    const p = puffsIn(0, 60);
    expect(p.length).toBeGreaterThan(10);
    for (const q of p) expect(q.out).toBeGreaterThan(0.5);
    expect(puffsIn(0, 60)).toEqual(p);
  });
  it('on the beat: 1 on it, 0 halfway', () => {
    expect(onBeat(0, 0, 120)).toBeCloseTo(1);
    expect(onBeat(0.25, 0, 120)).toBeCloseTo(0);
    expect(onBeat(1.0, 0, 120)).toBeCloseTo(1);
  });
});

describe('the show', () => {
  it('two modes: one to watch, one to play', () => {
    expect(VENUS_SHOW_MODES.map((m) => m.sub)).toEqual(['見て楽しむ', '動かして遊ぶ']);
  });
  it('its own beats (borrowed until its real ones come)', () => {
    expect(VENUS_BEATS.length).toBeGreaterThan(0);
  });
  it('every picture it draws is in public/', () => {
    const pub = join(__dirname, '../../public');
    const all = Object.values(VENUS_SHOW_PIC).flat();
    for (const p of all) expect(existsSync(join(pub, p)), p).toBe(true);
  });
});
