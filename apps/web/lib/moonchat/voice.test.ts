import { describe, expect, it } from 'vitest';
import { FRIEND_IDS } from './faceBoxes';
import { cleanForSpeech, createVoiceQueue, japaneseVoices, pickVoice, profileFor, resolveProfile, voiceHint, type SynthLike, type VoiceLike } from './voice';

const V = (name: string, lang: string): VoiceLike => ({ name, lang, voiceURI: name });
class U { text: string; lang = ''; pitch = 1; rate = 1; volume = 1; voice: unknown = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.text = t; } }
const mock = (voices: VoiceLike[] = []) => {
  const spoken: U[] = []; let cancels = 0;
  const s: SynthLike = { speak: (u: U) => { spoken.push(u); }, cancel: () => { cancels++; }, resume: () => {}, getVoices: () => voices };
  return { s, spoken, cancels: () => cancels };
};

describe('profile', () => {
  it('is deterministic and inside the spread for every friend', () => {
    for (const id of FRIEND_IDS) {
      const a = profileFor(id); expect(profileFor(id)).toEqual(a);
      expect(a.pitch).toBeGreaterThanOrEqual(1.3); expect(a.pitch).toBeLessThanOrEqual(2.0);
      expect(a.rate).toBeGreaterThanOrEqual(0.9); expect(a.rate).toBeLessThanOrEqual(1.3);
    }
  });
  it('friends differ from each other', () => {
    expect(new Set(FRIEND_IDS.map((i) => profileFor(i).pitch)).size).toBeGreaterThan(FRIEND_IDS.length / 2);
  });
  it('overrides are clamped; a missing override keeps the default', () => {
    expect(resolveProfile('e01', { e01: { pitch: 9, rate: 0 } })).toMatchObject({ pitch: 2, rate: 0.5 });
    expect(resolveProfile('e01', {})).toEqual(profileFor('e01'));
    expect(resolveProfile('e01', { e01: { pitch: NaN } }).pitch).toBe(profileFor('e01').pitch);
  });
});

describe('cleanForSpeech', () => {
  it('drops emoji, markers, urls and lone symbols', () => {
    expect(cleanForSpeech('やったー😀！ https://x.y/z')).toBe('やったー！');
    expect(cleanForSpeech('[:happy:] ほら :smile: 見て')).toBe('ほら 見て');
    expect(cleanForSpeech('♪〜★')).toBeNull();
    expect(cleanForSpeech('😀😀')).toBeNull();
    expect(cleanForSpeech('')).toBeNull();
  });
});

describe('voice choice', () => {
  const all = [V('Alex', 'en-US'), V('Kyoko', 'ja-JP'), V('Other', 'ja'), V('Hattori', 'ja-JP')];
  it('prefers ja-JP, deterministic per preference', () => {
    expect(japaneseVoices(all).map((v) => v.name)).toEqual(['Kyoko', 'Hattori', 'Other']);
    expect(pickVoice(all, { voicePref: 1 })?.name).toBe('Hattori');
    expect(pickVoice(all, { voicePref: 3 })?.name).toBe('Kyoko');
    expect(pickVoice(all, { voicePref: 0, voiceURI: 'Other' })?.name).toBe('Other');
    expect(pickVoice([V('Alex', 'en-US')], { voicePref: 0 })).toBeNull();
  });
  it('hint says what is wrong', () => {
    expect(voiceHint([], false)).toMatch(/使えません/);
    expect(voiceHint([V('Alex', 'en-US')])).toMatch(/見つかりません/);
    expect(voiceHint(all)).toMatch(/3こ/);
  });
});

describe('queue', () => {
  it('speaks cleaned lines with the friend profile and voice', () => {
    const m = mock([V('Kyoko', 'ja-JP')]);
    const q = createVoiceQueue(m.s, U as never, { enabled: true });
    expect(q.say('e01', 'こんにちは😀')).toBe(true);
    const u = m.spoken[0];
    expect(u.text).toBe('こんにちは'); expect(u.pitch).toBe(profileFor('e01').pitch); expect((u.voice as VoiceLike).name).toBe('Kyoko'); expect(q.count).toBe(1);
    u.onend?.(); expect(q.count).toBe(0);
  });
  it('is silent when off, for empty text, and after mute; cancel clears', () => {
    const m = mock();
    const q = createVoiceQueue(m.s, U as never);
    expect(q.say('e01', 'こんにちは')).toBe(false); expect(m.spoken).toHaveLength(0);
    q.setEnabled(true);
    expect(q.say('e01', '😀')).toBe(false);
    q.say('e01', 'ひとつめ'); q.say('e01', 'ふたつめ'); expect(q.count).toBe(2);
    q.cancel(); expect(q.count).toBe(0); expect(m.cancels()).toBe(1);
    q.setEnabled(false); expect(m.cancels()).toBe(2); expect(q.say('e01', 'x')).toBe(false);
  });
  it('unlock speaks one silent utterance, once', () => {
    const m = mock(); const q = createVoiceQueue(m.s, U as never, { enabled: true });
    q.unlock(); q.unlock(); expect(m.spoken).toHaveLength(1); expect(m.spoken[0].volume).toBe(0);
  });
  it('test() cancels first and uses overrides', () => {
    const m = mock(); const q = createVoiceQueue(m.s, U as never, { overrides: { e02: { pitch: 1.1 } } });
    q.test('e02'); expect(m.cancels()).toBe(1); expect(m.spoken[0].pitch).toBe(1.1);
  });
  it('a throwing synth does not break the chat', () => {
    const q = createVoiceQueue({ speak() { throw new Error('x'); }, cancel() {}, getVoices: () => [] }, U as never, { enabled: true });
    expect(q.say('e01', 'こんにちは')).toBe(false);
  });
});
