import { describe, expect, it } from 'vitest';
import { META_MAX_BYTES, MOON_LEVEL, metaOf, readMeta, renderPlan } from './adapter';

const P = (text: string, level = MOON_LEVEL, meta?: unknown) => renderPlan({ text, speaker: { id: 'e01' }, level, meta });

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
  it('the mood drives the face, the motion, the marks and the backdrop', () => {
    const s = P('えっ！？うそでしょ！？');
    expect([s.expr, s.motion, s.marks, s.backdrop, s.hold?.v]).toEqual(['wide', 'jolt', ['lines'], 'surprise', 'o']);
    const j = P('やったー！');
    expect([j.expr, j.motion, j.marks]).toEqual(['happy', 'hop', ['sparkle']]);
    expect(P('こんにちは').backdrop).toBeNull();
  });
  it('the viewer dials cap it: ひかえめ has no typography, no backdrop, no camera push', () => {
    const c = P('えっ！？すごい！！', { gag: 'calm', show: 'calm' });
    expect(c.runs).toHaveLength(1);
    expect([c.backdrop, c.cam.push, c.marks]).toEqual([null, 0, []]);
    const n = P('えっ！？すごい！！');
    expect(n.runs.length).toBeGreaterThan(1);
  });
  it('typography: the text is kept whole in the runs', () => {
    const s = '今日は月がきれいだね！？';
    expect(P(s).runs.map((r) => r.text).join('')).toBe(s);
    expect(P(s, { gag: 'strong', show: 'strong' }).runs.map((r) => r.text).join('')).toBe(s);
  });
  it('a long line takes the slow push', () => {
    const t = 'きょうね、月の魔法でお花がさいたの。ほんとにきれいだったから、あとでいっしょに見にいこうよ。';
    expect(P(t).long).toBe(true);
    expect(P(t).cam.slow).toBe(true);
    expect(P('やあ').cam.slow).toBe(false);
  });
  it('stage 2 hooks exist but stay out of the drawing', () => {
    const h = P('ガーン…そんなぁ').hooks;
    expect(Object.keys(h).sort()).toEqual(['arms', 'cutIn', 'gagFace', 'gagWord']);
  });
});

describe('meta', () => {
  it('the sender meta is a few bytes and round-trips', () => {
    const m = metaOf(P('やったー！うれしい！！'));
    expect(JSON.stringify(m).length).toBeLessThan(40);
    expect(readMeta(m)).toEqual(m);
    expect(P('こんにちは', MOON_LEVEL, { v: 1, mood: 'celebrate', lv: 2 }).mood).toBe('celebrate');
  });
  it('a bad or oversize meta is ignored, never an error', () => {
    expect(readMeta({ v: 2, mood: 'joy' })).toBeNull();
    expect(readMeta({ v: 1, mood: 'nope' })).toBeNull();
    expect(readMeta('x')).toBeNull();
    expect(readMeta({ v: 1, mood: 'joy', pad: 'x'.repeat(META_MAX_BYTES) })).toBeNull();
    expect(P('えっ！？', MOON_LEVEL, { v: 1, mood: 'joy', pad: 'x'.repeat(3000) }).mood).toBe('surprise');
  });
});
