import { describe, expect, it } from 'vitest';
import { BANK_MAX_MORAE } from '@obolo/shared';
import { BankReader, capReading, cleanKana, moraCount, speakable } from './bank-reading';

describe('声のバンク: the reading made at the send', () => {
  it('leaves out emoji, links and control characters', () => {
    expect(speakable('やっほー😀 https://x.y/z\nまたね')).toBe('やっほー またね');
  });
  it('counts morae like the phone does (small kana join, っ ー ん count)', () => {
    expect(moraCount('キョーモ')).toBe(3);
    expect(moraCount('チョット')).toBe(3);
    expect(moraCount('アリガトー。')).toBe(5);
  });
  it('keeps only what the voice can say', () => {
    expect(cleanKana('オハヨー！ABCキョー')).toBe('オハヨー！キョー');
  });
  it('cuts a long reading and keeps its accent in step', () => {
    const kana = 'ア'.repeat(BANK_MAX_MORAE + 20);
    const r = capReading({ kana, accent: Array(BANK_MAX_MORAE + 20).fill(1) });
    expect(moraCount(r.kana)).toBe(BANK_MAX_MORAE);
    expect(r.accent).toHaveLength(BANK_MAX_MORAE);
  });
  it('reads kanji with kuromoji when OpenJTalk is not there', async () => {
    const reader = new BankReader('no-such-python-here', '/nowhere.py');
    const r = await reader.read('今日もいい天気だね😀');
    reader.close();
    expect(r?.kana).toBe('キョウモイイテンキダネ');
    expect(r?.accent).toBeUndefined();
  }, 30_000);
  it('reads nothing from words with nothing to say', async () => {
    const reader = new BankReader('no-such-python-here', '/nowhere.py');
    expect(await reader.read('😀🎉')).toBeNull();
    reader.close();
  });
});
