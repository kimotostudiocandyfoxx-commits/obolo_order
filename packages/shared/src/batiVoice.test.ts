import { describe, expect, it } from 'vitest';
import { BATI_FIXED_VOICES, BATI_VOICE_SPEED, batiDefaultVoice, BATI_DEFAULT_VOICES, batiFixedVoice, BATI_PERSONALITY_IDS, batiSpeakSpeed, batiStoryVoice, BATI_VOICE_GROUP, mediaAge, mediaAllowed } from './index';

const now = new Date('2026-11-22T00:00:00Z');
describe('M-R248: the photo and the voice, by age', () => {
  it('under 13 or no birth year: never; 13〜15: with the guardian; 16+: own consent', () => {
    expect(mediaAge(null, now)).toBe('under13');
    expect(mediaAge(2014, now)).toBe('under13');
    expect(mediaAge(2013, now)).toBe('teen');
    expect(mediaAge(2011, now)).toBe('teen');
    expect(mediaAge(2010, now)).toBe('adult');
    expect(mediaAllowed({ birthYear: 2015, consent: true, guardian: true }, now)).toBe(false);
    expect(mediaAllowed({ birthYear: null, consent: true, guardian: true }, now)).toBe(false);
    expect(mediaAllowed({ birthYear: 2012, consent: true, guardian: false }, now)).toBe(false);
    expect(mediaAllowed({ birthYear: 2012, consent: true, guardian: true }, now)).toBe(true);
    expect(mediaAllowed({ birthYear: 1990, consent: true, guardian: false }, now)).toBe(true);
    expect(mediaAllowed({ birthYear: 1990, consent: false, guardian: true }, now)).toBe(false);
  });
  it('M-R252: the branch without the photo and voice stays so, whatever year comes later', () => {
    expect(mediaAllowed({ birthYear: 1990, consent: true, guardian: true, media: false }, now)).toBe(false);
    expect(mediaAllowed({ birthYear: 1990, consent: true, guardian: false, media: true }, now)).toBe(true);
  });
});

describe('M-R250: the fallback (Gemini) {bati} voices by egg × personality', () => {
  it('every personality has a group, every egg × group a voice', () => {
    for (const p of BATI_PERSONALITY_IDS) expect(BATI_VOICE_GROUP[p]).toBeTruthy();
    for (const egg of ['moon', 'sun'] as const) for (const g of ['bright', 'calm', 'rare'] as const) expect(BATI_DEFAULT_VOICES[egg][g].gemini).toBeTruthy();
    expect(batiDefaultVoice()).toEqual({ gemini: 'Leda', pitch: 3 });
    expect(batiDefaultVoice('sun', 'king').gemini).toBe('Orus');
  });
});

describe('M-R342: every {bati} speaks in the fixed voice of its egg, at 1.3×', () => {
  it('both eggs: 活発なマスコットキャラ (the ♂ voice first chosen is not used); still two constants', () => {
    expect(BATI_FIXED_VOICES).toEqual({ moon: '270c409c18d14a60a81ad8c2f24007b9', sun: '270c409c18d14a60a81ad8c2f24007b9' });
    expect(batiFixedVoice('moon')).toBe(BATI_FIXED_VOICES.moon);
    expect(batiFixedVoice('sun')).toBe(BATI_FIXED_VOICES.sun);
  });
  it('no egg known: the Moon egg’s voice', () => {
    expect(batiFixedVoice()).toBe(BATI_FIXED_VOICES.moon);
    expect(batiFixedVoice(null)).toBe(BATI_FIXED_VOICES.moon);
  });
  it('the server’s own ids win, each egg by itself; an empty one is the constant', () => {
    expect(batiFixedVoice('sun', { sun: 'x' })).toBe('x');
    expect(batiFixedVoice('moon', { sun: 'x', moon: '' })).toBe(BATI_FIXED_VOICES.moon);
  });
  it('1.3× (a reading style’s speed on top, within Fish’s 0.5–2)', () => {
    expect(BATI_VOICE_SPEED).toBe(1.3);
    expect(batiSpeakSpeed()).toBe(1.3);
    expect(batiSpeakSpeed(0.9)).toBe(1.17);
    expect(batiSpeakSpeed(1.8)).toBe(2);
  });
  it('the story’s pre-made lines are kept once per distinct voice: the same voice for both eggs → one set', () => {
    expect(batiStoryVoice('moon')).toBe('バティ:moon');
    expect(batiStoryVoice('sun')).toBe('バティ:moon');
    // split again later: each egg its own set
    expect(batiStoryVoice('sun', { moon: 'a', sun: 'b' })).toBe('バティ:sun');
    expect(batiStoryVoice('moon', { moon: 'a', sun: 'b' })).toBe('バティ:moon');
  });
});

describe('voiceCloneAllowed (client 2026-12-11, 半月編 decision 5)', () => {
  const now = new Date('2026-12-12T00:00:00Z');
  it('15 and over: their own consent is enough', async () => {
    const { voiceCloneAllowed } = await import('./batiVoice');
    expect(voiceCloneAllowed({ birthYear: 2011, consent: true, guardian: false }, now)).toBe(true);
    expect(voiceCloneAllowed({ birthYear: 2000, consent: true, guardian: false }, now)).toBe(true);
    expect(voiceCloneAllowed({ birthYear: 2000, consent: false, guardian: true }, now)).toBe(false);
  });
  it('13〜14: the guardian too; under 13 or no year or the no-media branch: never', async () => {
    const { voiceCloneAllowed } = await import('./batiVoice');
    expect(voiceCloneAllowed({ birthYear: 2012, consent: true, guardian: false }, now)).toBe(false);
    expect(voiceCloneAllowed({ birthYear: 2012, consent: true, guardian: true }, now)).toBe(true);
    expect(voiceCloneAllowed({ birthYear: 2015, consent: true, guardian: true }, now)).toBe(false);
    expect(voiceCloneAllowed({ birthYear: null, consent: true, guardian: true }, now)).toBe(false);
    expect(voiceCloneAllowed({ birthYear: 2000, consent: true, guardian: true, media: false }, now)).toBe(false);
  });
});
