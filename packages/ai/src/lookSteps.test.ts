import { describe, expect, it } from 'vitest';
import { batiCharacterPrompt, foodNameOf, lookEditOf, lookPick4Prompt, lookStepPrompt } from './prompts/lookSteps';
import type { LlmProvider } from './types';

const llm = (answer: string | Error): LlmProvider => ({
  name: 'fake',
  chat: async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  },
});

describe('the food’s name out of the answer as said', () => {
  it('the model’s name when it is part of what was said', async () => {
    expect(await foodNameOf(llm('カレー'), 'ゼロ時零分カレーだよ。')).toBe('カレー');
    expect(await foodNameOf(llm('「チーズバーガー」。'), 'やっぱりチーズバーガーかな')).toBe('チーズバーガー');
  });
  it('an invented, empty or failed answer falls back on the rules', async () => {
    expect(await foodNameOf(llm('ラーメン'), 'ゼロ時零分カレーだよ。')).toBe('カレー');
    expect(await foodNameOf(llm('NONE'), 'カレーだよ')).toBe('カレー');
    expect(await foodNameOf(llm(new Error('down')), 'えっと、いちごが好きです')).toBe('いちご');
    expect(await foodNameOf(undefined, 'おにぎり')).toBe('おにぎり');
  });
});

describe('the pictures’ words', () => {
  it('a newborn {bati} is the food itself, 2D anime, with no gender sign drawn', () => {
    const p = batiCharacterPrompt('カレー');
    expect(p).toContain('IS "カレー" itself');
    expect(p).toContain('2D Japanese anime');
    expect(p).toContain('no gender sign');
    expect(p).not.toMatch(/♀|♂|\bowl\b|creature's body shape/);
  });
  it('a step asks for the change first, clearly visible, from the picture it has now', () => {
    const p = lookStepPrompt('bati', '翼を生やして', false, 'pure chroma-key blue (#0000FF)');
    expect(p).toMatch(/^Edit the first image/);
    expect(p).toContain('"翼を生やして"');
    expect(p).toContain('chroma-key blue');
    expect(p).toContain('clearly visible');
    // R28's 「do not redesign / change ONLY this」 made the model change nothing (client 2026-11-30)
    expect(p).not.toMatch(/Do not redesign|Change ONLY/);
    expect(lookStepPrompt('self', 'この翼みたいにして', true)).toContain('never copy a face');
  });
  it('the wish as an English instruction goes first, the words as said beside it; the second try is stronger', () => {
    const p = lookStepPrompt('self', '金髪にしてほしい', false, undefined, undefined, { edit: 'Change the hair colour to bright golden blonde' });
    expect(p).toContain('Edit the first image (an illustrated character): Change the hair colour to bright golden blonde. (asked in Japanese as: "金髪にしてほしい")');
    expect(p.indexOf('golden blonde')).toBeLessThan(p.indexOf('stays as it is'));
    const again = lookStepPrompt('self', '金髪にしてほしい', false, undefined, undefined, { edit: 'Change the hair colour to blonde.', stronger: true });
    expect(again).toContain('big, bold and obvious');
    expect(again).not.toContain('clearly visible');
  });
  it("one's own look may be bold; only the real problems stay in its rules ({bati}'s keep theirs)", () => {
    const own = lookStepPrompt('self', '剣を持たせて');
    expect(own).toContain('no blood, gore or open wounds');
    expect(own).not.toContain('no weapons');
    expect(lookStepPrompt('bati', '剣を持たせて')).toContain('no weapons');
  });
  it('a reference picture with the part to use: only that part is taken from the second image', () => {
    const p = lookStepPrompt('self', '', true, undefined, 'この髪型');
    expect(p).toContain('Use only the "この髪型" from the second image.');
    expect(p).toContain('Make its "この髪型" like the "この髪型" in the second image');
    expect(p).toContain('never copy a face');
    expect(lookStepPrompt('bati', '翼を生やして', true, undefined, 'この服の色')).toContain('"翼を生やして"');
    expect(lookStepPrompt('bati', '翼を生やして', true, undefined, 'この服の色')).toContain('Use only the "この服の色" from the second image.');
    // no picture: no part either
    expect(lookStepPrompt('bati', '翼を生やして', false, undefined, 'この服の色')).not.toContain('second image');
  });
  it('the wish as one English instruction (lookEditOf): the model’s line, else nothing', async () => {
    expect(await lookEditOf(llm('Change the hair colour to bright golden blonde.'), 'self', '金髪にしてほしい')).toBe('Change the hair colour to bright golden blonde.');
    expect(await lookEditOf(llm('"Put a black top hat on the head."\nExtra'), 'self', '帽子をかぶせて')).toBe('Put a black top hat on the head.');
    // a Japanese, empty, failed or missing answer: '' (the prompt keeps the words as said)
    expect(await lookEditOf(llm('髪を金色にする'), 'self', '金髪にしてほしい')).toBe('');
    expect(await lookEditOf(llm(''), 'self', '金髪にしてほしい')).toBe('');
    expect(await lookEditOf(llm(new Error('down')), 'self', '金髪にしてほしい')).toBe('');
    expect(await lookEditOf(undefined, 'self', '金髪にしてほしい')).toBe('');
    expect(await lookEditOf(llm('x'), 'self', '')).toBe('');
  });
  it('the four first pictures differ in heads (3 / 4 / 5 / 6, client 2026-11-30)', () => {
    const heads = [0, 1, 2, 3].map((i) => /exactly (\d) heads tall/.exec(lookPick4Prompt(i, { photo: true }))?.[1]);
    expect(heads).toEqual(['3', '4', '5', '6']);
    expect(lookPick4Prompt(0, { photo: false, wish: '銀色の髪の旅人' })).toContain('銀色の髪の旅人');
  });
});
