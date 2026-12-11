import { describe, expect, it } from 'vitest';
import { animalOf, BATI2_FORM_VOICE_LEAN, BATI2_VOICE_KEYS, bati2StyleOfScores, bati2StoryVoice, bati2StyleFallback, bati2StyleOf, bati2VoiceKey, bati2VoiceOf, bati2VoiceSeason, halfBirthDue, HalfBati2Body } from './halfMoon';

describe('H1 {bati2}: the animal as said (HALF-S001)', () => {
  it.each([
    ['ねこ', 'ねこ'],
    ['えっと、おおかみ！', 'おおかみ'],
    ['ペンギンかな', 'ペンギン'],
    ['好きな動物は、りゅうです', 'りゅう'],
    ['うさぎが好き', 'うさぎ'],
    ['シロクマ', 'シロクマ'],
  ])('%s → %s', (said, animal) => expect(animalOf(said)).toBe(animal));
  it('never empty', () => expect(animalOf('えっと')).toBe('えっと'));
});

describe('H1: when the birth plays', () => {
  const at = new Date(2026, 11, 10, 22, 0);
  it('not on the day of joining', () => expect(halfBirthDue({ ordered: true, orderedAt: at, born: false }, new Date(2026, 11, 10, 23, 59))).toBe(false));
  it('the next day', () => expect(halfBirthDue({ ordered: true, orderedAt: at, born: false }, new Date(2026, 11, 11, 0, 1))).toBe(true));
  it('never again once born, never for a non-member', () => {
    expect(halfBirthDue({ ordered: true, orderedAt: at, born: true }, new Date(2026, 11, 12))).toBe(false);
    expect(halfBirthDue({ ordered: false, orderedAt: at, born: false }, new Date(2026, 11, 12))).toBe(false);
  });
});

describe('H1: the body and the voice pick', () => {
  it('the egg and a short animal', () => {
    expect(HalfBati2Body.safeParse({ egg: 'winter', animal: 'ねこ' }).success).toBe(true);
    expect(HalfBati2Body.safeParse({ egg: 'moon', animal: 'ねこ' }).success).toBe(false);
    expect(HalfBati2Body.safeParse({ egg: 'summer', animal: '' }).success).toBe(false);
  });
});

describe('H1: the voice fits the look (client 2026-12-11)', () => {
  it('eight voices, the round-2 candidate ids', () => {
    expect(BATI2_VOICE_KEYS).toEqual(['winter-1-cute', 'winter-2-cool', 'winter-3-mystic', 'winter-4-genki', 'summer-1-cute', 'summer-2-cool', 'summer-3-mystic', 'summer-4-genki']);
    expect(bati2VoiceKey('summer', 'mystic')).toBe('summer-3-mystic');
    expect(bati2VoiceSeason('summer-2-cool')).toBe('summer');
    expect(bati2StoryVoice('winter-4-genki')).toBe('バティ2:winter-4-genki');
  });
  it.each([
    ['cool', 'cool'],
    ['Genki.', 'genki'],
    [' mystic\n', 'mystic'],
    ['CUTE', 'cute'],
    ['cute or cool', null],
    ['', null],
    ['cuteness', null],
  ])('the answer %j → %s', (a, st) => expect(bati2StyleOf(a)).toBe(st));
  it('the fallback never changes for the same seed, and spreads', () => {
    expect(bati2StyleFallback('abc')).toBe(bati2StyleFallback('abc'));
    expect(new Set(Array.from({ length: 40 }, (_, i) => bati2StyleFallback(`id-${i}`))).size).toBe(4);
  });
  it('the kept voice, never one of the other season', () => {
    expect(bati2VoiceOf({ id: 'x', season: 'winter', voice: 'winter-2-cool' })).toBe('winter-2-cool');
    expect(bati2VoiceSeason(bati2VoiceOf({ id: 'x', season: 'winter', voice: 'summer-2-cool' }))).toBe('winter');
    expect(bati2VoiceOf({ id: 'x', season: 'summer' })).toBe(bati2VoiceKey('summer', bati2StyleFallback('x')));
  });
});

describe('client 2026-12-11: the voice pick, round 2 (scores + the form lean)', () => {
  it('the highest score wins', () => expect(bati2StyleOfScores('{"cute":2,"cool":5,"mystic":3,"genki":1}', 'winter-1')).toBe('cool'));
  it('the form lean decides a tie', () => {
    expect(bati2StyleOfScores('{"cute":4,"cool":2,"mystic":4,"genki":1}', 'winter-2')).toBe('mystic');
    expect(bati2StyleOfScores('{"cute":4,"cool":4,"mystic":2,"genki":4}', 'summer-1')).toBe('cool');
  });
  it('a lean never beats a clear winner', () => expect(bati2StyleOfScores('{"cute":5,"cool":1,"mystic":2,"genki":3}', 'summer-3')).toBe('cute'));
  it('every form of both seasons has a lean, and the leans cover all four voices', () => {
    expect(Object.keys(BATI2_FORM_VOICE_LEAN).sort()).toEqual(['summer-1', 'summer-2', 'summer-3', 'summer-4', 'winter-1', 'winter-2', 'winter-3', 'winter-4']);
    expect(new Set(Object.values(BATI2_FORM_VOICE_LEAN)).size).toBe(4);
  });
  it('unreadable answers give null', () => {
    for (const a of ['', 'cute', '{"cute":"x"}', null]) expect(bati2StyleOfScores(a as string)).toBeNull();
  });
});
