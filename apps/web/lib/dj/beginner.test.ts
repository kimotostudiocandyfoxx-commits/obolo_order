import { describe, expect, it } from 'vitest';
import { autoMixAt, autoMixFrom, autoMixSeconds, beatsAt, bpmFits, challengeTick, CHALLENGES, crowdMood, hypeAdd, hypeDecay, keepStars, keysFit, LOW_CUT, phraseAt, quantizeDelay, shouldOffer, starsFor, suits, todaysChallenge, totalStars, unlockedPads, waitToGrid, type ChallengeSnap } from './beginner';

const snap = (o: Partial<ChallengeSnap> = {}): ChallengeSnap => ({ t: 0, aPlaying: true, bPlaying: true, crossfader: 0, mixed: false, mixedOnNow: false, inPhaseFor: 0, usedSync: false, usedAuto: false, hype: 0, ...o });

describe('the beat grid and quantize', () => {
  it('beats from the first beat', () => {
    expect(beatsAt(1.5, 0.5, 120)).toBe(2);
  });
  it('waits to the next beat / bar; a tap just after a line is on it', () => {
    expect(waitToGrid(2.5, 1, 120)).toBeCloseTo(0.25);
    expect(waitToGrid(2.03, 1, 120)).toBe(0);
    expect(waitToGrid(5, 4, 120)).toBeCloseTo(1.5);
  });
  it('quantize off or no tempo: at once', () => {
    expect(quantizeDelay(0.5, 120, false)).toBe(0);
    expect(quantizeDelay(0.5, null, true)).toBe(0);
    expect(quantizeDelay(0.5, 120, true)).toBeCloseTo(0.25);
  });
});

describe('「今！」', () => {
  it('lights in the last 2 beats of a phrase and just after the line, not at the very start', () => {
    expect(phraseAt(14.5).now).toBe(true);
    expect(phraseAt(16.4).now).toBe(true);
    expect(phraseAt(10).now).toBe(false);
    expect(phraseAt(0.3).now).toBe(false);
  });
  it('every other boundary (32 beats) is the bigger one', () => {
    expect(phraseAt(31).big).toBe(true);
    expect(phraseAt(15).big).toBe(false);
  });
});

describe('〔つなぐ〕', () => {
  it('goes from the leaning deck into the other, A → B', () => {
    expect(autoMixFrom(0.1)).toBe(0);
    expect(autoMixFrom(0.9)).toBe(1);
    expect(autoMixAt(0, 0).xf).toBe(0);
    expect(autoMixAt(0.5, 0).xf).toBeCloseTo(0.5);
    expect(autoMixAt(1, 0).xf).toBe(1);
    expect(autoMixAt(1, 1).xf).toBe(0);
  });
  it('the basses swap at half time: never both full', () => {
    expect(autoMixAt(0.2, 0)).toMatchObject({ lowOut: 0, lowIn: LOW_CUT });
    expect(autoMixAt(0.8, 0)).toMatchObject({ lowOut: LOW_CUT, lowIn: 0 });
    for (let t = 0; t <= 1; t += 0.05) {
      const m = autoMixAt(t, 0);
      expect(m.lowOut + m.lowIn).toBeLessThanOrEqual(LOW_CUT / 2 + 0.001);
    }
  });
  it('8 bars at the tempo', () => {
    expect(autoMixSeconds(120)).toBe(16);
    expect(autoMixSeconds(null)).toBe(16);
  });
});

describe('★ songs that suit', () => {
  it('BPM within 6%, half / double counted', () => {
    expect(bpmFits(128, 124)).toBe(true);
    expect(bpmFits(128, 64)).toBe(true);
    expect(bpmFits(128, 100)).toBe(false);
  });
  it('Camelot neighbours; unknown keys never block', () => {
    expect(keysFit('8A', '9A')).toBe(true);
    expect(keysFit('12A', '1A')).toBe(true);
    expect(keysFit('8A', '8B')).toBe(true);
    expect(keysFit('8A', '3B')).toBe(false);
    expect(keysFit(null, '8A')).toBeNull();
    expect(suits({ bpm: 128, key: null }, { bpm: 126 })).toBe(true);
    expect(suits({ bpm: 128, key: '8A' }, { bpm: 126, key: '3B' })).toBe(false);
    expect(suits(null, { bpm: 126 })).toBe(false);
  });
});

describe('盛り上がりメーター', () => {
  it('rises with events, capped, and settles back', () => {
    let h = 0;
    for (let i = 0; i < 10; i++) h = hypeAdd(h, 'mixNow');
    expect(h).toBe(1);
    expect(hypeDecay(0.5, 10, true)).toBeCloseTo(0.38);
    expect(hypeDecay(0.01, 10, false)).toBe(0);
    expect(crowdMood(0.9)).toBe('wild');
    expect(crowdMood(0.1)).toBe('calm');
  });
});

describe('challenges', () => {
  const mix = CHALLENGES.find((c) => c.id === 'mix2')!;
  const beat = CHALLENGES.find((c) => c.id === 'beat')!;
  it('clear with stars by the time left; out of time; going', () => {
    expect(challengeTick(mix, snap({ t: 10, mixed: true }))).toEqual({ kind: 'clear', stars: 3 });
    expect(challengeTick(mix, snap({ t: 61 }))).toEqual({ kind: 'timeout' });
    expect(challengeTick(mix, snap({ t: 20 }))).toEqual({ kind: 'going', left: 40 });
    expect(starsFor(mix, 40)).toBe(2);
    expect(starsFor(mix, 55)).toBe(1);
  });
  it('lining up the beat by hand does not count with SYNC', () => {
    expect(beat.done(snap({ inPhaseFor: 4, usedSync: true }))).toBe(false);
    expect(beat.done(snap({ inPhaseFor: 4 }))).toBe(true);
  });
  it('the best stars are kept; stars open pad sounds', () => {
    let s = keepStars({}, 'mix2', 2);
    s = keepStars(s, 'mix2', 1);
    expect(s.mix2).toBe(2);
    s = keepStars(s, 'beat', 3);
    expect(totalStars(s)).toBe(5);
    expect(unlockedPads(s).map((u) => u.id)).toEqual(['hornHigh']);
  });
  it('{bati} offers at most once a day; today’s challenge skips the 3-star ones', () => {
    expect(shouldOffer(null, '2026-12-09', true)).toBe(true);
    expect(shouldOffer('2026-12-09', '2026-12-09', true)).toBe(false);
    expect(shouldOffer('2026-12-08', '2026-12-09', false)).toBe(false);
    const all3 = Object.fromEntries(CHALLENGES.map((c) => [c.id, 3]));
    expect(todaysChallenge(all3, '2026-12-09')).toBeNull();
    const c = todaysChallenge({ mix2: 3 }, '2026-12-09');
    expect(c && c.id).not.toBe('mix2');
  });
});
