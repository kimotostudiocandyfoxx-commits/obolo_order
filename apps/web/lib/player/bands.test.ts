import { describe, expect, it } from 'vitest';
import { bandLayout, lyricAt, lyricWindow, MIN_BAND, untimedLyrics } from './bands';

describe('M-R409 square and bands', () => {
  it('upright: the square is the full width, bands above and below share the rest', () => {
    const l = bandLayout(390, 844);
    expect(l.orient).toBe('portrait');
    expect(l.square).toEqual({ x: 0, y: 227, w: 390, h: 390 });
    expect(l.a).toEqual({ x: 0, y: 0, w: 390, h: 227 });
    expect(l.b).toEqual({ x: 0, y: 617, w: 390, h: 227 });
  });
  it('sideways: the same square, the bands go left and right', () => {
    const l = bandLayout(844, 390);
    expect(l.orient).toBe('landscape');
    expect(l.square).toEqual({ x: 227, y: 0, w: 390, h: 390 });
    expect(l.a).toEqual({ x: 0, y: 0, w: 227, h: 390 });
    expect(l.b).toEqual({ x: 617, y: 0, w: 227, h: 390 });
  });
  it('never cropped: the square always fits the screen; a nearly square screen keeps room for the bands', () => {
    for (const [w, h] of [
      [390, 844],
      [844, 390],
      [500, 520],
      [1024, 1024],
      [320, 568],
    ] as const) {
      const l = bandLayout(w, h);
      expect(l.square.x).toBeGreaterThanOrEqual(0);
      expect(l.square.y).toBeGreaterThanOrEqual(0);
      expect(l.square.x + l.square.w).toBeLessThanOrEqual(w);
      expect(l.square.y + l.square.h).toBeLessThanOrEqual(h);
      expect(l.square.w).toBe(l.square.h);
      const band = l.orient === 'portrait' ? l.a!.h : l.a!.w;
      expect(band).toBeGreaterThanOrEqual(MIN_BAND);
    }
  });
  it('picture only (no bands): as big as the screen allows, centred, nothing beside it', () => {
    const l = bandLayout(500, 520, false);
    expect(l.square).toEqual({ x: 0, y: 10, w: 500, h: 500 });
    expect(l.a).toBeNull();
    expect(l.b).toBeNull();
  });
});

describe('the lyrics in band B', () => {
  const timed = [
    { t: 2, text: 'いち' },
    { t: 5, text: 'に' },
    { t: 9, text: 'さん' },
  ];
  it('timed words: the line being sung and the next', () => {
    expect(lyricAt(timed, 0)).toBe(-1);
    expect(lyricAt(timed, 6)).toBe(1);
    expect(lyricWindow(timed, 6).lines).toEqual(['に', 'さん']);
    expect(lyricWindow(timed, 0).lines).toEqual(['いち', 'に']);
    expect(lyricWindow(timed, 99).lines).toEqual(['さん']);
  });
  it('words with no timing: a few at a time, moving on with the song', () => {
    const lines = untimedLyrics('あ\n\nい\nう\nえ\n');
    expect(lines.map((l) => l.text)).toEqual(['あ', 'い', 'う', 'え']);
    expect(lyricAt(lines, 3)).toBeNull();
    expect(lyricWindow(lines, 0, 2, 20).lines).toEqual(['あ', 'い']);
    expect(lyricWindow(lines, 11, 2, 20).lines).toEqual(['う', 'え']);
  });
  it('no words: nothing (the band shows the title only)', () => {
    expect(lyricWindow([], 3)).toEqual({ lines: [], current: -1 });
  });
});
