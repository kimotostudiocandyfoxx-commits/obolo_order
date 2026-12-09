import { describe, expect, it } from 'vitest';
import { FREE_MODE, LESSONS, lessonSkip, lessonsOpen, LESSON_LOCKED_NOTE, parsePrefs, radioGuideStep, RADIO_GUIDE, radioIntroLine, shows, type ControlId } from './moonBooth';

const base = { phase: 'ready' as const, songStarted: false, mediaOk: true, dismissed: false, busy: false };

describe('the radio magic in three steps (client 2026-12-09)', () => {
  it('talk first (ON AIR), then the song, then ON AIR again to end', () => {
    expect(radioGuideStep(base)).toBe('intro');
    expect(RADIO_GUIDE.intro.point).toBe('onair');
    expect(radioGuideStep({ ...base, phase: 'onair' })).toBe('talk');
    expect(RADIO_GUIDE.talk.point).toBe('play');
    expect(radioGuideStep({ ...base, phase: 'onair', songStarted: true })).toBe('finish');
    expect(RADIO_GUIDE.finish.point).toBe('onair');
  });
  it('a member whose voice is not recorded skips the talking: the song step at once', () => {
    expect(radioGuideStep({ ...base, phase: 'onair', mediaOk: false })).toBe('song');
    expect(radioIntroLine('夜のステップ')).toContain('夜のステップ');
  });
  it('no guide before the booth starts, while saving, at the end, when dismissed or under a lesson / challenge', () => {
    for (const phase of ['cold', 'saving', 'done'] as const) expect(radioGuideStep({ ...base, phase })).toBeNull();
    expect(radioGuideStep({ ...base, dismissed: true })).toBeNull();
    expect(radioGuideStep({ ...base, busy: true })).toBeNull();
  });
});

describe('the booth opens free; the lessons open with Order', () => {
  it('nothing is hidden: every control shows in the free booth', () => {
    const ids: ControlId[] = ['play', 'cue', 'sync', 'tempo', 'jog', 'track', 'pads', 'padMode', 'hotcue', 'loop', 'key', 'eq', 'low', 'filter', 'fxMenu', 'chFader', 'xfader', 'phase', 'scratch', 'auto'];
    for (const id of ids) expect(shows(FREE_MODE, id)).toBe(true);
  });
  it('lessons (and challenges) are locked until the member is Obolo Order', () => {
    expect(lessonsOpen(false)).toBe(false);
    expect(lessonsOpen(true)).toBe(true);
    expect(LESSON_LOCKED_NOTE).toContain('オーダー');
  });
  it('〔つぎへ〕 moves a lesson on, and the last step ends it', () => {
    const l = LESSONS[0];
    expect(lessonSkip({ lesson: l.id, step: 0 }).state).toEqual({ lesson: l.id, step: 1 });
    const end = lessonSkip({ lesson: l.id, step: l.steps.length - 1 });
    expect(end.state).toBeNull();
    expect(end.finished?.id).toBe(l.id);
    expect(lessonSkip(null).state).toBeNull();
  });
  it('lesson endings no longer talk about modes opening', () => {
    for (const l of LESSONS) expect(l.end).not.toMatch(/モード/);
  });
  it('stored prefs from the mode era still read (the mode is kept, unknown values fall back)', () => {
    expect(parsePrefs({ mode: 'normal', done: [1] }).done).toEqual([1]);
    expect(parsePrefs({ mode: 'weird', done: 'x' })).toMatchObject({ mode: 'easy', done: [] });
  });
});
