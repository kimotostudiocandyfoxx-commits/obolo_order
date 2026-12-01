import { describe, expect, it } from 'vitest';
import { batiFormPrompt, cleanFormDetail, decideBatiForms } from './prompts/batiForms';

const llm = (answer: string) => ({ name: 'fake', chat: async () => answer });
const KEY = 'pure chroma-key blue (#0000FF)';

describe('the food gacha: four forms of a food (client 2026-12-01)', () => {
  it('a preset food: its four hand-made forms, no model asked', async () => {
    let asked = 0;
    const r = await decideBatiForms({ name: 'fake', chat: async () => (asked++, '') }, 'ぷりん');
    expect(r.by).toBe('preset');
    expect(r.forms.map((f) => f.name)).toEqual(['プリンペンギン', 'カラメル帽子のねこ', 'ぷるぷるスライム', 'プリンの騎士']);
    expect(r.forms.every((f) => f.key === 'green')).toBe(true);
    expect(asked).toBe(0);
  });

  it('the model picks four different shapes and names them; its words are checked', async () => {
    const r = await decideBatiForms(
      llm(
        JSON.stringify({
          key: 'magenta',
          forms: [
            { shape: 'cat', name: 'おにぎりねこ', line: 'のりのマントが自慢。', en: 'its body is a white rice ball, a nori sheet as a cape' },
            { shape: 'cat', name: 'にばんめのねこ', en: 'x' },
            { shape: 'unicorn', name: 'ユニコーン', en: 'x' },
            { shape: 'whale', name: 'Rice Whale', en: 'with the word RICE written on it' },
            { shape: 'owl', name: '「うめぼしふくろう」', line: 'see https://x', en: 'an umeboshi as its belly' },
          ],
        }),
      ),
      'おにぎり',
    );
    expect(r.by).toBe('model');
    expect(r.forms).toHaveLength(4);
    expect(new Set(r.forms.map((f) => f.shape)).size).toBe(4);
    expect(r.forms[0]).toMatchObject({ shape: 'cat', name: 'おにぎりねこ', line: 'のりのマントが自慢。', key: 'magenta' });
    expect(r.forms[0].en).toContain('nori sheet as a cape');
    // a latin name → the pattern name; writing in the detail → left out
    expect(r.forms[1]).toMatchObject({ shape: 'whale', name: 'おにぎりくじら' });
    expect(r.forms[1].en).not.toContain('RICE');
    expect(r.forms[2]).toMatchObject({ shape: 'owl', name: 'うめぼしふくろう' });
    expect(r.forms[2].line).toBeUndefined();
    // the fourth filled by the hash, different from the three
    expect(r.forms[3].name).toContain('おにぎり');
  });

  it('no model, a broken answer or an error → four by the food’s hash', async () => {
    for (const l of [undefined, { name: 'mock', chat: async () => '' }, llm('not json'), { name: 'x', chat: async () => Promise.reject(new Error('down')) }]) {
      const r = await decideBatiForms(l, 'いちご');
      expect(r.by).toBe('hash');
      expect(r.forms).toHaveLength(4);
      expect(new Set(r.forms.map((f) => f.shape)).size).toBe(4);
    }
  });

  it('the prompt: the rules first, short, the food is the body, the kami touch, no writing', () => {
    const p = batiFormPrompt('カレー', { en: 'a small chubby baby dragon whose whole body is curry roux' }, KEY);
    expect(p.startsWith('Rules:')).toBe(true);
    expect(p.indexOf('NO writing')).toBeLessThan(p.indexOf('カレー'));
    expect(p.indexOf('nothing scary')).toBeLessThan(p.indexOf('カレー'));
    expect(p).toContain('#0000FF');
    expect(p).toContain('kami-sakuga');
    expect(p).toContain('2 to 2.5 heads');
    expect(p.length).toBeLessThan(1500);
    expect(batiFormPrompt('雨の音', { en: 'a little cat' }, KEY, 'sound')).toContain('the sound "雨の音" itself');
  });

  it('the detail words are plain and free of writing, people and weapons', () => {
    expect(cleanFormDetail('its belly is white rice')).toBe('its belly is white rice');
    expect(cleanFormDetail('a sign that says hello')).toBeUndefined();
    expect(cleanFormDetail('holding a sword')).toBeUndefined();
    expect(cleanFormDetail('日本語')).toBeUndefined();
    expect(cleanFormDetail('x'.repeat(300))).toBeUndefined();
  });
});
