import { describe, expect, it } from 'vitest';
import { META_MAX_BYTES, metaOf, readMeta, renderPlan } from './adapter';

const P = (text: string, meta?: unknown) => renderPlan({ text, speaker: { id: 'e01' }, meta });

describe('renderPlan', () => {
  it('reads the mood from the words (rules, no model)', () => {
    expect(P('やったー！うれしい').mood).toBe('joy');
    expect(P('えっ！？うそでしょ').mood).toBe('surprise');
    expect(P('おつかれさま').mood).toBe('calm');
    expect(P('おめでとう！！').mood).toBe('celebrate');
  });
  it('is the same on every phone for the same line', () => {
    expect(JSON.stringify(P('やったー！うれしい'))).toBe(JSON.stringify(P('やったー！うれしい')));
  });
  it('the mood drives the emotion slot, the motion and the marks', () => {
    const s = P('えっ！？うそでしょ！？');
    expect([s.expr, s.motion, s.marks, s.hold?.v]).toEqual(['surprised', 'jolt', ['lines'], 'o']);
    const j = P('やったー！');
    expect([j.expr, j.motion, j.marks]).toEqual(['happy', 'hop', ['sparkle']]);
    expect(P('あはは、おもしろい').expr).toBe('laugh');
    expect(P('ちょっと失敗しちゃった').expr).toBe('sad');
    expect(P('えへへ、てれちゃう').expr).toBe('shy');
    expect(P('うーん、どうしようかな').expr).toBe('thinking');
    expect(P('おつかれさま').expr).toBe('neutral');
  });
  it('there is one curated look: no levels, no gags, no ladder, no hooks in the plan', () => {
    const keys = Object.keys(P('おめでとう！！'));
    for (const k of ['hooks', 'ladder', 'particles', 'level']) expect(keys).not.toContain(k);
    expect(P('えっ！？すごい！！').runs.length).toBeGreaterThan(1);
  });
  it('typography keeps the text whole', () => {
    const s = '今日は月がきれいだね！？';
    expect(P(s).runs.map((r) => r.text).join('')).toBe(s);
  });
  it('a long line takes the slow push', () => {
    const t = 'きょうね、月の魔法でお花がさいたの。ほんとにきれいだったから、あとでいっしょに見にいこうよ。';
    expect(P(t).long).toBe(true);
    expect(P(t).cam.slow).toBe(true);
    expect(P('やあ').cam.slow).toBe(false);
  });
});

describe('meta', () => {
  it('the sender meta is a few bytes and round-trips', () => {
    const m = metaOf(P('やったー！うれしい！！'));
    expect(JSON.stringify(m).length).toBeLessThan(30);
    expect(readMeta(m)).toEqual(m);
    expect(P('こんにちは', { v: 1, mood: 'celebrate' }).mood).toBe('celebrate');
  });
  it('a bad or oversize meta is ignored, never an error', () => {
    expect(readMeta({ v: 2, mood: 'joy' })).toBeNull();
    expect(readMeta({ v: 1, mood: 'nope' })).toBeNull();
    expect(readMeta('x')).toBeNull();
    expect(readMeta({ v: 1, mood: 'joy', pad: 'x'.repeat(META_MAX_BYTES) })).toBeNull();
    expect(P('えっ！？', { v: 1, mood: 'joy', pad: 'x'.repeat(3000) }).mood).toBe('surprise');
  });
});
