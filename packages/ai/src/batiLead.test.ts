import { peelTalkLead, talkWordsOnly } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { buddyAnswer, parseTagged, TaggedSplitter, tidyAnswer } from './buddy';
import type { LlmProvider } from './types';

/**
 * Client 2026-12-09 (R66 on a phone): {bati}'s face/motion JSON showed as words while the answer streamed. Whatever
 * order the beats, the face tag and the kind come in, and however small the pieces, the words never start with them.
 */
const WORDS = 'ナシレマの「レマ」は、マレー語で「脂っこい」っていう意味なんだって。ココナッツミルクで炊くからだよ。';
const LEADS = [
  `[{"e":"smile","m":"hop"},{"e":"normal","m":"nod"}]\n[normal]\n${WORDS}`,
  `[{"e":"smile","m":"hop"},{"e":"normal","m":"nod"}]${WORDS}`,
  `[normal][{"e":"smile","m":"hop"},{"e":"normal","m":"nod"}]\n${WORDS}`,
  `[normal]\n[{"e":"smile","m":"hop"},{"e":"normal","m":"nod"}]\n${WORDS}`,
  `[{"e":"smile","m":"hop"} , {"e":"normal","m":"nod"} ]\n${WORDS}`,
  `[\n  {"e":"smile","m":"hop"},\n  {"e":"normal","m":"nod"}\n]\n[normal]\n${WORDS}`,
  '```json\n[{"e":"smile","m":"hop"},{"e":"normal","m":"nod"}]\n```\n' + WORDS,
  `{smile hop}[{"e":"smile","m":"hop"},{"e":"normal","m":"nod"}][normal]\n${WORDS}`,
];

function streamIn(text: string, size: number): string {
  let out = '';
  const s = new TaggedSplitter((t) => (out += t));
  for (let i = 0; i < text.length; i += size) s.push(text.slice(i, i + size));
  return out;
}

describe('the beats never show as words (client 2026-12-09)', () => {
  it.each(LEADS.map((l, i) => [i, l] as const))('lead %i: parseTagged keeps the words only, and the beats', (_i, raw) => {
    const p = parseTagged(raw);
    expect(p.body).toBe(WORDS);
    expect(p.kind).toBe('normal');
    expect(p.faces?.[0]?.face).toBe('smile');
  });

  it.each(LEADS.flatMap((l, i) => [1, 2, 3, 7].map((n) => [i, n, l] as const)))('lead %i streamed in %i-character pieces: nothing of the lead is shown', (_i, n, raw) => {
    const out = streamIn(raw, n);
    expect(out).not.toMatch(/[[\]{}"`]|"e"|normal/);
    expect(out.length).toBeGreaterThan(10);
    expect(WORDS.startsWith(out.slice(0, 10))).toBe(true);
  });

  it('a search kind after the beats still asks for the search, and shows nothing', () => {
    let out = '';
    const s = new TaggedSplitter((t) => (out += t));
    for (const c of '[{"e":"thinking","m":"tilt"}]\n[search]\n') s.push(c);
    expect(s.want).toBe('search');
    expect(out).toBe('');
  });

  it('tidyAnswer and the screen guard take a lead off any final text', () => {
    expect(tidyAnswer(LEADS[3])).toBe(WORDS);
    expect(talkWordsOnly(LEADS[0])).toContain('ナシレマ');
    expect(talkWordsOnly('[{"e":"smile"')).toBe('');
    expect(talkWordsOnly('[速報] 今日は晴れ')).toBe('[速報] 今日は晴れ');
    expect(peelTalkLead('[{"e":"smile","m":"hop"},{"e":"normal"').state).toBe('open');
  });

  it('a reply that is only beats gets a short line, never the JSON', async () => {
    const llm = { name: 'stub', oneCall: true, chat: async () => '[{"e":"smile","m":"hop"}]\n[normal]\n' } as unknown as LlmProvider;
    const r = await buddyAnswer(llm, { buddyName: 'バティ', persona: {} as never, memorySummary: null, userDisplayName: 'ユキ', locale: 'ja' }, [{ role: 'user', text: 'やあ' }], undefined, {});
    expect(r.text).not.toMatch(/[[\]{}"]/);
    expect(r.text.length).toBeGreaterThan(3);
  });

  it('the two-call path (no one-call provider) keeps the beats out of the words too', async () => {
    let n = 0;
    const llm = { name: 'stub', chat: async () => (n++ === 0 ? 'normal' : `[normal][{"e":"smile","m":"hop"}]\n${WORDS}`) } as unknown as LlmProvider;
    const r = await buddyAnswer(llm, { buddyName: 'バティ', persona: {} as never, memorySummary: null, userDisplayName: 'ユキ', locale: 'ja' }, [{ role: 'user', text: 'レマって？' }], undefined, {});
    expect(r.text).toBe(WORDS);
  });
});
