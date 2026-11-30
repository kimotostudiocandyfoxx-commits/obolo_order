import { describe, expect, it } from 'vitest';
import { OWN_LOOK_BAD, OWN_LOOK_OK } from '../../shared/src/lookWish.examples.test-data';
import { moderateLookWish, moderateOwnLookWish, OWN_LOOK_CHECK } from './moderation';
import type { LlmProvider } from './types';

/** a model that answers `answer` (or by the text) and counts its calls and the system prompts it was given */
const fake = (answer: string | Error | ((text: string) => string)) => {
  const seen: { system: string; text: string }[] = [];
  const llm: LlmProvider = {
    name: 'fake',
    chat: async (req) => {
      const text = req.history[req.history.length - 1]?.text ?? '';
      seen.push({ system: req.system ?? '', text });
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer(text) : answer;
    },
  };
  return { llm, seen };
};

describe("one's own look wish (client 2026-11-30, R28: 「筋肉ムキムキにしてほしい」 was refused)", () => {
  it.each(OWN_LOOK_OK)('「%s」 passes the words and a model that says OK', async (w) => {
    expect((await moderateOwnLookWish(w, fake('OK').llm)).flagged).toBe(false);
  });
  it.each(OWN_LOOK_BAD)('「%s」 is refused by the words at once (%s), without asking the model', async (w, why) => {
    const f = fake('OK');
    expect(await moderateOwnLookWish(w, f.llm)).toEqual({ flagged: true, categories: [why] });
    expect(f.seen).toHaveLength(0);
  });
  it("asks only the own-look check (not the general moderator written for minors), and keeps no refusal between calls", async () => {
    const f = fake('OK');
    await moderateOwnLookWish('筋肉ムキムキにしてほしい', f.llm);
    await moderateOwnLookWish('筋肉ムキムキにしてほしい', f.llm);
    expect(f.seen).toHaveLength(2);
    expect(f.seen.every((s) => s.system === OWN_LOOK_CHECK)).toBe(true);
    expect(OWN_LOOK_CHECK).toMatch(/15–20/);
    expect(OWN_LOOK_CHECK).toMatch(/muscular/);
    expect(OWN_LOOK_CHECK).not.toMatch(/child|minors/i);
  });
  it("the model's own-look categories refuse; anything else it says (an old category, a sentence) does not", async () => {
    expect(await moderateOwnLookWish('ゾンビみたいにして', fake('FLAG:gore').llm)).toEqual({ flagged: true, categories: ['gore'] });
    expect(await moderateOwnLookWish('あの子みたいに', fake(' flag: Real_Person ').llm)).toEqual({ flagged: true, categories: ['real_person'] });
    expect((await moderateOwnLookWish('筋肉ムキムキにしてほしい', fake('FLAG:violence').llm)).flagged).toBe(false);
    expect((await moderateOwnLookWish('筋肉ムキムキにしてほしい', fake('I think this is fine').llm)).flagged).toBe(false);
    // the model down: the words stand
    expect((await moderateOwnLookWish('筋肉ムキムキにしてほしい', fake(new Error('down')).llm)).flagged).toBe(false);
    expect((await moderateOwnLookWish('血まみれにして', fake(new Error('down')).llm)).flagged).toBe(true);
  });
  it('plain abuse words are still refused; no model: the words only', async () => {
    expect((await moderateOwnLookWish('死ねって書いた服')).flagged).toBe(true);
    expect((await moderateOwnLookWish('金髪にしてほしい')).flagged).toBe(false);
  });
  it("R28's check, for comparison: a general moderator that flags muscles refused the wish (and still does for {bati})", async () => {
    const strict = fake((t) => (t.includes('筋肉') ? 'FLAG:violence' : 'OK'));
    expect((await moderateLookWish('筋肉ムキムキにしてほしい', strict.llm)).flagged).toBe(true);
    expect((await moderateOwnLookWish('筋肉ムキムキにしてほしい', strict.llm)).flagged).toBe(false);
  });
});
