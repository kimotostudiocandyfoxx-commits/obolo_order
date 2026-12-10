import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { obolonNameLine, OBOLON_NAME_LINES } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { STORIES } from '@/lib/onboarding/stories';
import { SYS002_ALONE } from '@/lib/onboarding/sys002';
import { AFTER_DAYS } from '@/lib/onboarding/after';
import type { Step } from '@/lib/onboarding/script';
import { fallbackWords, nameParts, voiceKey } from './voice';

const nameLines = (JSON.parse(readFileSync(resolve(__dirname, '../../public/story/voices/name-lines.json'), 'utf8')) as { lines: Record<string, { who: string; text: string }> }).lines;

const says = (steps: Step[]) => steps.flatMap((s) => (s.t === 'say' ? [{ who: s.voice ?? s.who, text: s.text }] : []));
const played = [...Object.values(STORIES).flatMap((d) => says(d.steps)), ...says(SYS002_ALONE), ...AFTER_DAYS.flatMap(says)];

describe('M-R357: OBOLON calls the member by name', () => {
  it('no OBOLON line of days 1–11 says 「お前」 to the member (only KIMORIN is still お前, and the name is asked as お前)', () => {
    const left = played.filter((l) => l.who === 'OBOLON' && l.text.includes('お前')).map((l) => l.text);
    for (const t of left) expect(['お前のことは、なんて呼べばいい？', 'お前は宇宙に行ってみたいと思うか？', '実はな、お前は、、、もう宇宙にいる。', 'これが、、、お前の、相方だ。', 'まだお前はObolo Orderじゃない。', 'お前はまだObolo Orderではない']).toContain(t);
  });

  it('every OBOLON {name} line as played is in the table and in name-lines.json (voiced per member)', () => {
    const lines = played.filter((l) => l.who === 'OBOLON' && l.text.includes('{name}'));
    expect(lines.length).toBeGreaterThan(18); // story a1c383a6 (WP2): the Order-invite, tree and island lines are gone. M-R415–M-R416: SYS-S003 and the long money talk are gone. M-R403: days 7–10 learn in {bati}'s chat (no 「、、、{name}は、ついに、…」)
    for (const l of lines) {
      expect(obolonNameLine(l.text), l.text).toBeTruthy();
      expect(nameLines[voiceKey('OBOLON', undefined, l.text)]?.text, l.text).toBe(l.text);
    }
    for (const l of OBOLON_NAME_LINES) expect(nameLines[voiceKey('OBOLON', undefined, l.text)], l.text).toBeTruthy();
  });

  it('while the member’s voice is not made: the words without the name only where the line reads naturally without it', () => {
    expect(fallbackWords('OBOLON', '{name}は、宇宙に、行ってみたいと思うか？')).toEqual(['宇宙に、行ってみたいと思うか？']);
    expect(fallbackWords('OBOLON', '、、、決めるのは、{name}だ。')).toEqual([]);
    expect(fallbackWords('OBOLON', '次は、、、{name}だ。好きな食べ物は？')).toEqual([]);
    // other lines with names keep their fixed words
    expect(fallbackWords('バティ', '{neo}、声で、返してみよう！')).toEqual(nameParts('{neo}、声で、返してみよう！'));
    expect(fallbackWords('OBOLON', '{bati}は、、、マナの力で、調べるのが、得意だ。')).toEqual(nameParts('{bati}は、、、マナの力で、調べるのが、得意だ。'));
  });
});
