import { describe, expect, it } from 'vitest';
import { sessionText } from './liveCaption';
import { liveWordsPlan } from './liveWords';

const plan = (os: 'ios' | 'android' | 'other', o: { inApp?: boolean; rec?: boolean; sends?: boolean; tap?: boolean } = {}) =>
  liveWordsPlan({ env: { os, inApp: !!o.inApp }, hasRecognizer: o.rec ?? true, sendsRecording: o.sends ?? true, hasStreamTap: o.tap ?? true });

describe('where the live words come from (client 2026-12-09: the free recogniser wherever it can be)', () => {
  it('Android and the desktop: the free recogniser, never the paid live words', () => {
    expect(plan('android')).toEqual({ engine: 'browser', record: true });
    expect(plan('other')).toEqual({ engine: 'browser', record: true });
    // no recogniser, or an in-app browser: nothing live — still not the paid one
    expect(plan('android', { rec: false })).toEqual({ engine: 'none', record: true });
    expect(plan('android', { inApp: true })).toEqual({ engine: 'none', record: true });
    expect(plan('other', { rec: false })).toEqual({ engine: 'none', record: true });
  });
  it('iPhone / iPad while the recording is sent: the paid live words (the free one would silence the take)', () => {
    expect(plan('ios')).toEqual({ engine: 'scribe', record: true });
    expect(plan('ios', { inApp: true })).toEqual({ engine: 'scribe', record: true });
    expect(plan('ios', { tap: false })).toEqual({ engine: 'none', record: true });
  });
  it('the mini voice seam (no recording sent): the free recogniser alone everywhere, no recorder', () => {
    expect(plan('ios', { sends: false })).toEqual({ engine: 'browser', record: false });
    expect(plan('android', { sends: false })).toEqual({ engine: 'browser', record: false });
    expect(plan('ios', { sends: false, rec: false })).toEqual({ engine: 'none', record: false });
  });
});

describe('a recogniser session’s words', () => {
  const r = (...t: [string, boolean][]) => t.map(([transcript, isFinal]) => ({ isFinal, 0: { transcript } }));
  it('rebuilt from every result — a result that keeps growing (Safari) is not repeated', () => {
    expect(sessionText(r(['あした', true], ['いこう', false]))).toBe('あしたいこう');
    expect(sessionText(r(['あしたいこう', false]))).toBe('あしたいこう');
    expect(sessionText([])).toBe('');
  });
});
