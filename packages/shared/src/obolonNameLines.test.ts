import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OBOLON_NAME_LINES, obolonNameLine, obolonNamelessWords } from './obolonNameLines';

const STORY = join(__dirname, '../../../apps/web/public/story');

interface Line {
  k: string;
  who?: string;
  text?: string;
  lines?: Line[];
}

/** every OBOLON line with {name} in the imported story (public/story/*.json) */
function storyNameLines(): string[] {
  const { parts } = JSON.parse(readFileSync(join(STORY, 'index.json'), 'utf8')) as { parts: string[] };
  const out = new Set<string>();
  const walk = (ls: Line[]) => {
    for (const l of ls) {
      if (l.k === 'say' && l.who === 'OBOLON' && l.text?.includes('{name}')) out.add(l.text);
      if (l.lines) walk(l.lines);
    }
  };
  for (const p of parts) for (const s of JSON.parse(readFileSync(join(STORY, `${p}.json`), 'utf8')) as { lines: Line[] }[]) walk(s.lines);
  return [...out];
}

describe('M-R357: OBOLON says the name — which lines read naturally without it', () => {
  it('lists every OBOLON {name} line of the story, and no other', () => {
    const story = storyNameLines();
    expect(story.length).toBeGreaterThan(30);
    expect(story.filter((t) => !obolonNameLine(t))).toEqual([]);
    expect(OBOLON_NAME_LINES.map((l) => l.text).filter((t) => !story.includes(t))).toEqual([]);
    expect(new Set(OBOLON_NAME_LINES.map((l) => l.text)).size).toBe(OBOLON_NAME_LINES.length);
  });

  it('a line allowed without the name has words to say, with no names in them', () => {
    for (const l of OBOLON_NAME_LINES) {
      expect(l.text).toContain('{name}');
      if (!l.allowNameless) expect(l.without).toBeUndefined();
      else {
        expect(l.without, l.text).toBeTruthy();
        expect(l.without).not.toMatch(/\{[a-z_0-9]+\}/);
        expect(l.without).toMatch(/[\p{L}\p{N}]/u);
      }
    }
  });

  it('says the words without the name, or nothing', () => {
    expect(obolonNamelessWords('{name}は、宇宙に、行ってみたいと思うか？')).toBe('宇宙に、行ってみたいと思うか？');
    expect(obolonNamelessWords('、、、{name}。もう一つ、教えておく。')).toBe('もう一つ、教えておく。');
    expect(obolonNamelessWords('、、、決めるのは、{name}だ。')).toBeNull();
    expect(obolonNamelessWords('{name}、、、か。')).toBeNull();
    expect(obolonNamelessWords('not listed {name}')).toBeNull();
  });
});
