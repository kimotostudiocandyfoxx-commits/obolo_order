import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import { JOURNEY, JUPITER_BEATS, PER_SECTION, SHOW_MODES, barSeconds, depthTarget, flightOf, nextBar, nextSection, partyFlipAfter, revealLength, revealSeconds } from './show';
import { MEMBER_SHADES, shadesFor } from './shades';
import { showVoiceOf } from './voice';

const mode = JUPITER_BEATS[0].mode;
const bar = barSeconds(mode.beat);

describe('Jupiter 森の旅 (client 2026-12-07 after R55): one journey', () => {
  it('sky → dive → floor → climb → back to the sky, a few artworks per stretch', () => {
    expect(JOURNEY[0]).toBe('sky');
    let s = JOURNEY[0];
    const seen = [s];
    for (let i = 0; i < 4; i++) seen.push((s = nextSection(s)));
    expect(seen).toEqual(['sky', 'dive', 'floor', 'climb', 'sky']);
    expect(PER_SECTION).toBe(2);
  });
  it('controls follow the stretch: free flight in the air and on the floor, across on the trunk', () => {
    expect(flightOf('sky')).toBe('sky');
    expect(flightOf('dive')).toBe('sky');
    expect(flightOf('floor')).toBe('sky');
    expect(flightOf('climb')).toBe('tree');
  });
  it('the camera sinks through the dive and stays down on the floor', () => {
    expect(depthTarget('sky', 99)).toBe(0);
    expect(depthTarget('dive', 0)).toBe(0);
    expect(depthTarget('dive', 3.5)).toBeGreaterThan(0.4);
    expect(depthTarget('dive', 3.5)).toBeLessThan(0.6);
    expect(depthTarget('dive', 100)).toBe(1);
    expect(depthTarget('floor', 0)).toBe(1);
  });
  it('the picker offers the journey (play) and the party (watch)', () => {
    expect(SHOW_MODES.map((m) => m.id)).toEqual(['journey', 'party']);
    expect(SHOW_MODES.map((m) => m.label)).toEqual(['森の旅', 'パーティー']);
  });
});

describe('Jupiter: the voice on a catch', () => {
  it('a reveal lasts its bars, or whole bars past a longer voice', () => {
    expect(revealLength(mode, null)).toBeCloseTo(revealSeconds(mode));
    expect(revealLength(mode, 0.5)).toBeCloseTo(revealSeconds(mode));
    const long = revealSeconds(mode) + 1;
    const len = revealLength(mode, long);
    expect(len).toBeGreaterThanOrEqual(long + 0.5 - 1e-9);
    expect(Math.abs(len / bar - Math.round(len / bar))).toBeLessThan(1e-6);
  });
  it("a member's picture is silent; a member's audio work plays", () => {
    expect(showVoiceOf({ id: 'w', kind: 'image', url: 'https://x/a.webp' } as unknown as HomeWork)).toBeNull();
    expect(showVoiceOf({ id: 'w', kind: 'audio', url: 'https://x/a.mp3?t=1' } as unknown as HomeWork)).toBe('https://x/a.mp3?t=1');
  });
});

describe('Jupiter パーティー', () => {
  it('the next maker flips on the bar line after the last reveal', () => {
    expect(partyFlipAfter(2 * bar, 0, mode)).toBeCloseTo(2 * bar);
    expect(partyFlipAfter(2 * bar + 0.01, 0, mode)).toBeCloseTo(3 * bar);
    expect(partyFlipAfter(5, 1, mode)).toBeCloseTo(nextBar(5, 1, bar));
  });
  it('everyone gets sunglasses at their eye line, except those who already wear them', () => {
    expect(shadesFor(null)).toBeNull();
    expect(shadesFor('/planets/sample/chibi-sapon.webp')).toEqual({ y: 0.29, cx: 0.5, w: 0.5 });
    expect(shadesFor('/planets/sample/chibi-mikie.webp')).toBeNull();
    expect(shadesFor('https://cdn/x/me-chibi.png')).toEqual(MEMBER_SHADES);
    for (const k of ['brother', 'kani', 'uni', 'shari']) {
      const s = shadesFor(`/planets/sample/chibi-${k}.webp`)!;
      expect(s.y).toBeGreaterThan(0.05);
      expect(s.y).toBeLessThan(0.5);
      expect(s.cx - s.w / 2).toBeGreaterThanOrEqual(0);
      expect(s.cx + s.w / 2).toBeLessThanOrEqual(1);
    }
  });
});
