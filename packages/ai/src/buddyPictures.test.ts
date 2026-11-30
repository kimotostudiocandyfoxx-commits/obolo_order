import { describe, expect, it } from 'vitest';
import { buddyAnswer } from './buddy';
import { batiOneCallRules, DEFAULT_PERSONA } from './prompts/bati';
import type { ChatRequest, LlmProvider } from './types';

const ctx = { buddyName: 'バティ', persona: DEFAULT_PERSONA, memorySummary: null, userDisplayName: 'ユキ', locale: 'ja' as const };

describe('client 2026-11-30: a picture only when asked for; none in the first talk', () => {
  it('not asked for: drawing is not mentioned to {bati} at all (it cannot add a picture by itself)', () => {
    const rules = batiOneCallRules('ja', { draw: false, drawOff: 'unasked' });
    expect(rules).not.toContain('[draw]：');
    expect(rules).not.toContain('もう絵を描けない');
  });

  it('a talk without pictures: words only, and never 「今日は、もう絵を描けない」', () => {
    const rules = batiOneCallRules('ja', { draw: false, drawOff: 'talk' });
    expect(rules).toContain('この話では、絵や写真は出さない');
    expect(rules).not.toContain('もう絵を描けない');
    expect(batiOneCallRules('en', { draw: false, drawOff: 'talk' })).toContain('No pictures in this talk');
  });

  it('the day’s pictures used up: as before', () => {
    expect(batiOneCallRules('ja', { draw: false })).toContain('もう絵を描けない');
    expect(batiOneCallRules('ja', { draw: false, drawOff: 'today' })).toContain('もう絵を描けない');
  });

  it('a [draw] that comes anyway in a talk without pictures: the answer in words, no picture', async () => {
    const seen: ChatRequest[] = [];
    const llm: LlmProvider = { name: 'x', oneCall: true, chat: async (q) => (seen.push(q), seen.length === 1 ? '[draw] a whale\n' : 'クジラは、とっても大きな海のどうぶつだよ。') };
    const r = await buddyAnswer(llm, ctx, [{ role: 'user', text: 'クジラってどんな見た目？' }], undefined, { draw: false, drawOff: 'talk' });
    expect(r.draw).toBeUndefined();
    expect(r.text).toBe('クジラは、とっても大きな海のどうぶつだよ。');
  });

  it('the Gemini chain: a sorting that says draw is not followed when drawing is off', async () => {
    const llm: LlmProvider = { name: 'gemini', chat: async (q) => (q.system.startsWith('Classify') ? 'draw: a red fox' : 'キツネは、オレンジ色の毛だよ。') };
    const r = await buddyAnswer(llm, ctx, [{ role: 'user', text: 'キツネってどんな見た目？' }], undefined, { draw: false, drawOff: 'talk' });
    expect(r.draw).toBeUndefined();
    expect(r.text).toBe('キツネは、オレンジ色の毛だよ。');
  });
});
