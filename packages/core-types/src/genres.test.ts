import { describe, expect, it } from 'vitest';
import { VOICE_DEFAULT_TEXT, VOICE_TEXT_MAX, cleanVoiceText, voiceTextOf, DEFAULT_VOICE_GENRE, FLAGGED_PLANETS, SATURN_GENRES, SATURN_GENRE_IDS, SATURN_GENRE_WORDS, SATURN_OSHI_MAX, STRANGER_HIDDEN_GENRES, isPlanetOpen, isSaturnGenreId, kindRules, saturnGenreOf, OshiGenresBody, WorkCreateBody } from './index';

describe('Saturn genres', () => {
  it('8 stable ids in the fixed order, 8 words, unique pastels', () => {
    expect(SATURN_GENRE_IDS).toEqual(['food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay']);
    expect(SATURN_GENRE_WORDS).toEqual(['たべもの', 'ペット', 'ぐち', 'リタイア', '推し活', 'ゲーム', 'ひとりごと', '声あそび']);
    expect(SATURN_GENRES.map((g) => g.id)).toEqual([...SATURN_GENRE_IDS]);
    expect(new Set(SATURN_GENRES.map((g) => g.hex)).size).toBe(8);
    expect(SATURN_OSHI_MAX).toBe(8);
    expect(DEFAULT_VOICE_GENRE).toBe('murmur');
    expect(STRANGER_HIDDEN_GENRES).toEqual(['vent']);
    expect(saturnGenreOf('vent')?.label).toBe('ぐち');
    expect(isSaturnGenreId('food')).toBe(true);
    expect(isSaturnGenreId('jazz')).toBe(false);
  });
  it('the work body takes a genre id only, the 推し body at most 8', () => {
    const base = { kind: 'voice', title: 't', mediaId: '3f1c6a52-0b0e-4b64-9a53-3a5a6a1d0c01' };
    expect(WorkCreateBody.safeParse({ ...base, genre: 'pet' }).success).toBe(true);
    expect(WorkCreateBody.safeParse({ ...base, genre: 'rock' }).success).toBe(false);
    expect(WorkCreateBody.safeParse(base).success).toBe(true);
    expect(OshiGenresBody.safeParse({ genres: [...SATURN_GENRE_IDS] }).success).toBe(true);
    expect(OshiGenresBody.safeParse({ genres: [...SATURN_GENRE_IDS, 'food'] }).success).toBe(false);
  });
});

describe('the per-planet gate and the kind rules', () => {
  it('Saturn is open only when the server passes it in; Jupiter / Mercury always; nothing else ever', () => {
    expect(FLAGGED_PLANETS).toEqual(['saturn']);
    expect(isPlanetOpen('saturn')).toBe(false);
    expect(isPlanetOpen('saturn', [])).toBe(false);
    expect(isPlanetOpen('saturn', ['saturn'])).toBe(true);
    expect(isPlanetOpen('jupiter') && isPlanetOpen('mercury')).toBe(true);
    expect(isPlanetOpen('venus', ['saturn'])).toBe(false);
    expect(isPlanetOpen('venus', ['venus'])).toBe(false);
  });
  it('voice rules: audio, 60 s, 2 MB', () => {
    expect(kindRules.voice).toMatchObject({ mainMedia: 'audio', role: 'audio', maxSeconds: 60, maxBytes: 2_000_000 });
  });
});

describe('the text of a voice', () => {
  it('cleans, caps at 140 characters and falls back to the genre default', () => {
    expect(VOICE_TEXT_MAX).toBe(140);
    expect(cleanVoiceText('  a\n\tb \u200b c  ')).toBe('a b c');
    expect(cleanVoiceText('あ'.repeat(200))).toHaveLength(140);
    expect(cleanVoiceText(null)).toBe('');
    for (const g of SATURN_GENRE_IDS) {
      expect(VOICE_DEFAULT_TEXT[g].length).toBeGreaterThan(0);
      expect(voiceTextOf('', g)).toBe(VOICE_DEFAULT_TEXT[g]);
    }
    expect(voiceTextOf('こんにちは', 'pet')).toBe('こんにちは');
  });
});
