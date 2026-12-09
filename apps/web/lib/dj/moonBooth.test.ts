import { describe, expect, it } from 'vitest';
import { alignment, beatOffset, DEFAULT_PREFS, finishLesson, lessonStep, lessonTick, LESSONS, loopTap, mergePrefs, nextLesson, samePrefs, nextPadMode, padModeIn, padModes, parsePrefs, shows, unlockedBy, type BoothSnapshot } from './moonBooth';

const snap = (s: Partial<BoothSnapshot> = {}): BoothSnapshot => ({ aPlaying: false, bPlaying: false, bLoaded: true, bSynced: false, lowB: 0, crossfader: 0.5, hotCueSet: false, loopOn: false, inPhaseFor: 0, ...s });

describe('Moon DJ booth modes', () => {
  it('かんたん shows play, SYNC, crossfader and pads only', () => {
    expect(shows('easy', 'play')).toBe(true);
    expect(shows('easy', 'sync')).toBe(true);
    expect(shows('easy', 'xfader')).toBe(true);
    expect(shows('easy', 'pads')).toBe(true);
    for (const id of ['cue', 'eq', 'filter', 'hotcue', 'loop', 'tempo', 'key', 'fxMenu', 'chFader'] as const) expect(shows('easy', id)).toBe(false);
  });
  it('ふつう adds CUE, EQ, filter, hot cues, LOOP; プロ adds tempo, FX, KEY', () => {
    for (const id of ['cue', 'eq', 'filter', 'hotcue', 'loop', 'chFader'] as const) expect(shows('normal', id)).toBe(true);
    for (const id of ['tempo', 'fxMenu', 'key'] as const) {
      expect(shows('normal', id)).toBe(false);
      expect(shows('pro', id)).toBe(true);
    }
  });
  it('the lesson can point at a control the mode hides (LOW shows the EQ)', () => {
    expect(shows('easy', 'eq', 'low')).toBe(true);
    expect(shows('easy', 'tempo', 'tempo')).toBe(true);
  });
  it('pad modes by mode, and the selector cycles within them', () => {
    expect(padModes('easy')).toEqual(['sampler']);
    expect(padModes('pro')).toEqual(['sampler', 'hotcue', 'fx']);
    expect(nextPadMode('normal', 'sampler')).toBe('hotcue');
    expect(nextPadMode('normal', 'hotcue')).toBe('sampler');
    expect(padModeIn('easy', 'fx')).toBe('sampler');
  });
});

describe('the one LOOP button', () => {
  it('off → 4 → 8 → 2 → off', () => {
    expect(loopTap(false, 4)).toEqual({ kind: 'on', beats: 4 });
    expect(loopTap(true, 4)).toEqual({ kind: 'size', beats: 8 });
    expect(loopTap(true, 8)).toEqual({ kind: 'size', beats: 2 });
    expect(loopTap(true, 2)).toEqual({ kind: 'off' });
  });
  it('a size outside the cycle goes back to 4', () => {
    expect(loopTap(true, 1)).toEqual({ kind: 'size', beats: 4 });
  });
});

describe('beat alignment', () => {
  it('wraps the offset to −0.5 … 0.5 beats', () => {
    expect(beatOffset(0.1, 0.2)).toBeCloseTo(0.1);
    expect(beatOffset(0.9, 0.1)).toBeCloseTo(0.2);
    expect(beatOffset(0.1, 0.9)).toBeCloseTo(-0.2);
    expect(beatOffset(0, 0.5)).toBe(-0.5);
  });
  it('in phase needs both the beat and the BPM close', () => {
    expect(alignment({ bpm: 124, phase: 0.3 }, { bpm: 124.1, phase: 0.33 }).inPhase).toBe(true);
    expect(alignment({ bpm: 124, phase: 0.3 }, { bpm: 126, phase: 0.3 }).inPhase).toBe(false);
    expect(alignment({ bpm: 124, phase: 0.3 }, { bpm: 124, phase: 0.5 }).inPhase).toBe(false);
    expect(alignment({ bpm: null, phase: 0 }, { bpm: 120, phase: 0 })).toEqual({ offset: 0, drift: null, inPhase: false });
  });
});

describe("{bati}'s lessons", () => {
  it('walks lesson 1 step by step and ends with what it unlocks', () => {
    let st = { lesson: 1, step: 0 } as ReturnType<typeof lessonTick>['state'];
    expect(lessonStep(st)?.control).toBe('play');
    expect(lessonTick(st, snap()).state).toEqual(st);
    let r = lessonTick(st, snap({ aPlaying: true }));
    expect(r.state).toEqual({ lesson: 1, step: 1 });
    expect(r.say).toContain('SYNC');
    st = r.state;
    r = lessonTick(st, snap({ aPlaying: true, bPlaying: true, bSynced: true }));
    st = r.state;
    r = lessonTick(st, snap({ lowB: -20 }));
    st = r.state;
    expect(lessonStep(st)?.control).toBe('xfader');
    r = lessonTick(st, snap({ crossfader: 1 }));
    expect(r.state).toBeNull();
    expect(r.finished?.unlocks).toBe('normal');
  });
  it('finishing moves the mode up (never down) and remembers the lesson', () => {
    const p = finishLesson(DEFAULT_PREFS, LESSONS[0]);
    expect(p).toEqual({ mode: 'normal', done: [1], stars: {}, asked: null });
    expect(finishLesson({ ...DEFAULT_PREFS, mode: 'pro' }, LESSONS[0]).mode).toBe('pro');
    expect(unlockedBy([1, 2])).toBe('pro');
    expect(nextLesson([1])?.id).toBe(2);
    expect(nextLesson([1, 2])).toBeNull();
  });
  it('reads stored prefs safely', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs({ mode: 'pro', done: [2, 1, 1, 9] })).toEqual({ mode: 'pro', done: [1, 2], stars: {}, asked: null });
    expect(parsePrefs({ mode: 'wizard' }).mode).toBe('easy');
  });
});

describe('prefs kept on the server too (client 2026-12-09)', () => {
  it('a new device takes the server copy', () => {
    expect(mergePrefs(null, { mode: 'normal', done: [1], stars: {}, asked: null })).toEqual({ mode: 'normal', done: [1], stars: {}, asked: null });
  });
  it('finished lessons from both; this device chose the mode', () => {
    expect(mergePrefs({ mode: 'easy', done: [2], stars: {}, asked: null }, { mode: 'pro', done: [1], stars: {}, asked: null })).toEqual({ mode: 'easy', done: [1, 2], stars: {}, asked: null });
  });
  it('nothing anywhere is the start', () => {
    expect(mergePrefs(null, null)).toEqual(DEFAULT_PREFS);
    expect(samePrefs({ mode: 'easy', done: [1], stars: {}, asked: null }, { mode: 'easy', done: [1], stars: {}, asked: null })).toBe(true);
  });
  it('challenge stars: the best per challenge from both; the latest day {bati} asked', () => {
    const m = mergePrefs({ mode: 'easy', done: [], stars: { mix2: 1, beat: 3 }, asked: '2026-12-08' }, { mode: 'easy', done: [], stars: { mix2: 2 }, asked: '2026-12-09' });
    expect(m.stars).toEqual({ mix2: 2, beat: 3 });
    expect(m.asked).toBe('2026-12-09');
    expect(parsePrefs({ stars: { ok: 2, bad: 7, 'x y': 1 } }).stars).toEqual({ ok: 2 });
  });
});
