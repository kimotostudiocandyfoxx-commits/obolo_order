import { describe, expect, it } from 'vitest';
import { chunkText } from './chunks';
import { fixLines, startsBadly } from './wrap';
import { splitDisplayLines } from './reveal';

const SAMPLES = [
  'やあ、きょうは いい てんきだね。おさんぽに いこうよ。',
  'うん。',
  '月の魔法でお花がさいたの。ほんとにきれいだったから、あとでいっしょに見にいこうよ。ぜったい気に入ると思う！それから、おべんとうも もっていこうね、おいしいおにぎりと たまごやきと くだものを たくさん。',
  'ロビンとマイが、あしたの Moon Garden で あそぼうって いってたよ。',
];
describe('fixLines', () => {
  it('joined, the lines give the text back', () => {
    for (const t of SAMPLES) for (const cpl of [8, 10, 12, 16, 22]) {
      const lines = splitDisplayLines(t, cpl);
      expect(lines.join('')).toBe(chunkText(t, cpl).join(''));
    }
  });
  it('no line starts with kinsoku characters', () => {
    for (const t of SAMPLES) for (const cpl of [6, 8, 10, 12, 16]) {
      const lines = splitDisplayLines(t, cpl);
      lines.slice(1).forEach((l) => expect(startsBadly(l)).toBe(false));
    }
  });
  it('no orphan of 1-2 characters at the end unless the whole text is that short', () => {
    for (const t of SAMPLES) for (const cpl of [8, 10, 12, 16, 22]) {
      const lines = splitDisplayLines(t, cpl);
      if (lines.length > 1) expect([...lines[lines.length - 1]].length).toBeGreaterThan(2);
    }
  });
  it('an orphan "ね。" is not left alone', () => {
    const l = fixLines(['やあ、', 'きょうは いい てんきだ', 'ね。', 'おさんぽに いこうよ。'], 14);
    expect(l.some((x) => x === 'ね。')).toBe(false);
    expect(l.join('')).toBe('やあ、きょうは いい てんきだね。おさんぽに いこうよ。');
  });
  it('a short text stays as it is', () => { expect(splitDisplayLines('うん。', 12)).toEqual(['うん。']); });
  it('lines stay within the slack', () => {
    for (const t of SAMPLES) for (const cpl of [8, 12, 16]) splitDisplayLines(t, cpl).forEach((l) => expect([...l].length).toBeLessThanOrEqual(cpl));
  });
});
