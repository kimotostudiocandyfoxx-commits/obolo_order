import { describe, expect, it } from 'vitest';
import { META_MAX_BYTES, autoSlot, cleanMarks, metaOf, readMeta, renderPlan, slotAt } from './adapter';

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
    expect(JSON.stringify(m).length).toBeLessThan(60);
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

describe('sticker choice in meta', () => {
  it('auto = the mood rules, neutral when unsure', () => {
    expect(autoSlot('やったー！')).toBe('happy');
    expect(autoSlot('おつかれさま')).toBe('neutral');
  });
  it("the sender's pick wins and is what the receiver shows (an id: built-in or pack)", () => {
    const m = metaOf(P('やったー！'), 'sad');
    expect(m.slot).toBe('sad');
    expect(P('やったー！', m).slotId).toBe('sad');
    expect(P('やったー！', m).chosen).toBe(true);
    expect(P('やったー！').chosen).toBe(false);
    expect(P('やったー！').slotId).toBe('happy');
    expect(P('やあ', { v: 1, mood: 'joy', slot: 'x12' }).slotId).toBe('x12');
    expect(JSON.stringify(m).length).toBeLessThan(60);
  });
  it('a bad slot id is ignored (the rules decide); unknown fields (move is reserved) are dropped', () => {
    expect(P('やったー！', { v: 1, mood: 'joy', slot: 'no way' }).slotId).toBe('happy');
    expect(readMeta({ v: 1, mood: 'joy', move: 'slash' })).toEqual({ v: 1, mood: 'joy' });
  });
  it('marks: validated, sorted, one per position, capped at 12, and turned into times at the voice pace', () => {
    const marks = [{ at: 6, slot: 'surprised' }, { at: 6, slot: 'sad' }, { at: -1, slot: 'sad' }, { at: 2.5, slot: 'sad' }, { at: 3, slot: 'a b' }, ...Array.from({ length: 20 }, (_, i) => ({ at: 20 + i, slot: 'x' + i }))];
    expect(cleanMarks(marks)).toHaveLength(12);
    expect(cleanMarks(marks)[0]).toEqual({ at: 6, slot: 'sad' });
    const p = P('ありがとう。でも、驚いたよ。', { v: 1, mood: 'joy', slot: 'happy', marks: [{ at: 6, slot: 'surprised' }, { at: 99, slot: 'sad' }] });
    expect(p.slotMarks).toHaveLength(1);
    expect(p.slotMarks[0].slot).toBe('surprised');
    expect(p.slotMarks[0].at).toBeGreaterThan(0.3);
    expect(slotAt(p, 0.1)).toBe('happy');
    expect(slotAt(p, p.slotMarks[0].at + 0.05)).toBe('surprised');
    expect(slotAt(P('やったー！'), 99)).toBe('neutral');
  });
  it('meta with 12 marks stays far under 2,048 bytes', () => {
    const m = metaOf(P('あ'), 'happy', Array.from({ length: 30 }, (_, i) => ({ at: i, slot: 'sticker' + i })));
    expect(m.marks).toHaveLength(12);
    expect(JSON.stringify(m).length).toBeLessThan(500);
  });
});
