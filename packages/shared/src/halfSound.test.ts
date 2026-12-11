import { describe, expect, it } from 'vitest';
import { HALF_SEED_CARDS, halfFeelingOf, halfSeedColorOf, halfSongStyle, halfSpeakText, halfSyncAt, halfTempoRatio, readHalfCompass, HalfCompassBody, HalfSpeakBody } from './halfSound';

describe('半月編 H3/H4', () => {
  it('reads a seed colour and a feeling from what was tapped or said', () => {
    expect(halfSeedColorOf('赤')).toBe('red');
    expect(halfSeedColorOf('青で')).toBe('blue');
    expect(halfSeedColorOf('きいろ')).toBe('yellow');
    expect(halfSeedColorOf('みどり')).toBeNull();
    expect(halfFeelingOf('うれしい')).toBe('happy');
    expect(halfFeelingOf('ひそひそ')).toBe('whispers');
    expect(halfFeelingOf('おまかせ')).toBeNull();
    expect(halfSpeakText('こんにちは', 'happy')).toBe('[happy] こんにちは');
    expect(halfSpeakText('こんにちは', null)).toBe('こんにちは');
  });
  it('has the script’s cards (red 4, blue 3, yellow 3)', () => {
    expect([HALF_SEED_CARDS.red.length, HALF_SEED_CARDS.blue.length, HALF_SEED_CARDS.yellow.length]).toEqual([4, 3, 3]);
  });
  it('the compass keeps the four words only, short, with no links or quotes', () => {
    expect(readHalfCompass('{"genre":"シティポップ","tempo":"速め","instrument":"シンセとベース","mood":"夜のドライブ"}')).toEqual({ genre: 'シティポップ', tempo: '速め', instrument: 'シンセとベース', mood: '夜のドライブ' });
    expect(readHalfCompass('{"readable": false}')).toBeNull();
    expect(readHalfCompass('{"genre":"https://x.com","tempo":"速め","instrument":"a","mood":"b"}')).toBeNull();
    expect(readHalfCompass('nope')).toBeNull();
    expect(readHalfCompass('{"genre":"「夜に駆ける」風のポップスでとても長い言葉が続く","tempo":"速め","instrument":"ピアノ","mood":"夜"}')?.genre.length).toBeLessThanOrEqual(16);
  });
  it('one of link / Bluena / おまかせ', () => {
    expect(HalfCompassBody.safeParse({ omakase: true }).success).toBe(true);
    expect(HalfCompassBody.safeParse({ link: 'https://youtu.be/abcdefg', omakase: true }).success).toBe(false);
    expect(HalfCompassBody.safeParse({}).success).toBe(false);
  });
  it('the song style is the cards and 135 BPM only', () => {
    expect(halfSongStyle(['シティポップ', 'https://evil'])).toEqual(['シティポップ', '135 BPM', 'Japanese vocals', 'catchy chorus']);
  });
  it('speak body: a feeling tag or null', () => {
    expect(HalfSpeakBody.safeParse({ text: 'やあ', feeling: 'happy', color: 'red' }).success).toBe(true);
    expect(HalfSpeakBody.safeParse({ text: 'やあ', feeling: null, color: 'blue' }).success).toBe(true);
    expect(HalfSpeakBody.safeParse({ text: 'やあ', feeling: 'excited', color: 'blue' }).success).toBe(false);
  });
  it('the radio: tempo to 135 (half / double when nearer) and the sync 8 beats before the end', () => {
    expect(halfTempoRatio(135)).toBe(1);
    expect(halfTempoRatio(120)).toBeCloseTo(1.125);
    expect(halfTempoRatio(70)).toBeCloseTo(67.5 / 70);
    expect(halfTempoRatio(null)).toBe(1);
    expect(halfSyncAt(60, 120)).toBeCloseTo(56);
  });
});
