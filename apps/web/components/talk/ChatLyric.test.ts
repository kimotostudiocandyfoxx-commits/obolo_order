import { describe, expect, it } from 'vitest';
import { chatLyricTokens } from './ChatLyric';
import { lyricWays, pickLyricWay, registerLyricWay } from '@/lib/talk/lyricWays';

describe('演出つよめ: the words as lyrics', () => {
  it('words in order, each knowing where it starts among the plain characters', () => {
    const t = chatLyricTokens('なるほどね、じゃあ明日いこう！');
    expect(t.map((x) => x.text).join('')).toBe('なるほどね、じゃあ明日いこう！');
    for (let i = 1; i < t.length; i++) expect(t[i].at).toBeGreaterThan(t[i - 1].at);
  });
  it('a shout is a hit: a strong entrance, big, in the speaker’s colour; a whisper flows small', () => {
    const shout = chatLyricTokens('やばい!!最高!!');
    const loud = shout.find((x) => x.text.includes('最高'))!;
    expect(['slam', 'zoom', 'stamp']).toContain(loud.way);
    expect(loud.hit).toBe(true);
    expect(loud.loud).toBe(true);
    expect(loud.size).toBeGreaterThanOrEqual(1.15);
    const quiet = chatLyricTokens('ねむい', [{ face: 'normal', shape: 'whisper' }]);
    expect(quiet.every((x) => x.way === 'flow' && x.size < 1)).toBe(true);
  });
  it('the ways are a registry: a new one with a higher priority takes the words it fits', () => {
    registerLyricWay({ id: 'test-spin', priority: 99, fits: (c) => c.text.includes('くるくる'), size: 1.1, css: '.cl-test-spin{}' });
    const t = chatLyricTokens('くるくる、まわる');
    expect(t[0].way).toBe('test-spin');
    expect(lyricWays().some((w) => w.id === 'test-spin')).toBe(true);
    expect(pickLyricWay({ loud: false, shout: false, big: false, index: 0, count: 1, text: 'ふつう' }).id).toBe('pop');
  });
  it('each sentence takes its own face (the second sentence sad flows)', () => {
    const t = chatLyricTokens('やった！でも、つかれた。', [{ face: 'smile', in: 'pop' }, { face: 'sad' }]);
    expect(t[0].way).not.toBe('flow');
    expect(t[t.length - 1].way).toBe('flow');
    expect(t[t.length - 1].hit).toBe(false);
  });
  it('at most one word in three is a hit when nothing is marked', () => {
    const t = chatLyricTokens('明日の夜ひま？土星のライブ見に行こうよ。チケットはわたしが取っておくから');
    expect(t.filter((x) => x.hit).length).toBeLessThanOrEqual(Math.max(1, Math.floor(t.length / 3)));
  });
});
