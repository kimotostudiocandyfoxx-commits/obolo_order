import { describe, expect, it } from 'vitest';
import { MAGICS, type SavedSpell } from '@obolo/shared';
import { STORIES_NEW_HOMES } from './stories';
import { DAY7_BEFORE_MR403 } from './day7';
import { DAY10_BEFORE_MR403, DAY8_BEFORE_MR403, DAY9_BEFORE_MR403 } from './outer';
import { MAKE_TOLD } from './workshop';
import { SPELLBOOK_APPEARS, SPELLBOOK_SHOWN } from './magics';
import { pageSpells } from '@/components/bati/SpellBook';
import type { Step } from './script';

const at = (steps: Step[], text: string) => steps.findIndex((s) => s.t === 'say' && s.text === text);

describe('M-R387: {bati} learns one magic on each planet', () => {
  // M-R401 (client 2026-12-03): days 4–6 learn in {bati}'s chat, the magic's words said by OBOLON after the line
  const WHAT: Record<number, string> = { 4: '、、、言葉を、、、一枚の絵に、変える魔法だ。', 5: '、、、言葉を、、、歌に、変える魔法だ。', 6: '、、、曲を、、、動く絵に、変える魔法だ。',
    // M-R403: days 7–10 the same way
    7: '、、、声と、曲を、混ぜて、届ける魔法だ。', 8: '、、、言葉を、、、一冊の物語に、変える魔法だ。', 9: '、、、絵と、曲と、声を、、、遊べる物に、変える魔法だ。', 10: '、、、絵を、、、手に取れる物の形に、変える魔法だ。' };
  const ONE_LINE = new Set([6, 7]);
  // M-R460: days 8–10 are the fast-forward (the magics are learned in it, unseen); their first visits learn nothing
  for (const m of MAGICS.filter((x) => x.day >= 4 && x.day <= 7)) {
    it(`day ${m.day} (M-R401 / M-R403): 『${m.name}』 in {bati}'s chat, right after it opens`, () => {
      const steps = STORIES_NEW_HOMES[m.day].steps;
      const room = steps.findIndex((s) => s.t === 'chatroom');
      expect(room).toBeGreaterThan(0);
      // story plan WP2 (M-R469(10)): days 4–5 — OBOLON's one line of what it does, then the telop (no 「覚えた」 line)
      if (m.day <= 5)
        return expect(steps.slice(room + 1, room + 6)).toEqual([
          { t: 'set', key: MAKE_TOLD, value: 'true' },
          { t: 'se', sound: 'sparkle' },
          m.day > 4 ? { t: 'spellbook', learn: m.id } : { t: 'spellbook', learn: m.id, glow: true },
          { t: 'say', who: 'OBOLON', text: m.day === 4 ? '、、、言葉を、、、一枚の絵に、変える魔法だ。' : '、、、言葉を、、、一曲の歌に、変える魔法だ。' },
          { t: 'caption', text: `{bati}が『${m.name}』を覚えた` },
        ]);
      expect(steps.slice(room + 1, room + 7)).toEqual([
        { t: 'set', key: MAKE_TOLD, value: 'true' },
        { t: 'se', sound: 'sparkle' },
        m.day > 4 ? { t: 'spellbook', learn: m.id } : { t: 'spellbook', learn: m.id, glow: true },
        // M-R469(10) (story plan WP3: days 6–7): OBOLON's one line of what it is, then the caption
        ...(ONE_LINE.has(m.day) ? [] : [{ t: 'say', who: 'OBOLON', text: `、、、{bati}が、『${m.name}』を、覚えた。` }]),
        { t: 'say', who: 'OBOLON', text: WHAT[m.day] },
        { t: 'caption', text: `{bati}が『${m.name}』を覚えた` },
        ...(ONE_LINE.has(m.day) ? [expect.anything()] : []),
      ]);
    });
  }
  const BEFORE: Record<number, Step[]> = { 7: DAY7_BEFORE_MR403, 8: DAY8_BEFORE_MR403, 9: DAY9_BEFORE_MR403, 10: DAY10_BEFORE_MR403 };
  for (const m of MAGICS.filter((x) => x.day >= 7 && x.day <= 10)) {
    // M-R389: the book appears on day 4 after the learning (D05-S007), so day 4's own learning only glows
    it(`day ${m.day} (before M-R403): 『${m.name}』 right after OBOLON's 「ついに、${m.makes}を、作れるようになる。」`, () => {
      const steps = BEFORE[m.day];
      const teach = at(steps, `、、、{name}は、ついに、${m.makes}を、作れるようになる。`);
      expect(teach).toBeGreaterThan(0);
      expect(steps.slice(teach + 1, teach + 6)).toEqual([
        { t: 'set', key: MAKE_TOLD, value: 'true' },
        { t: 'se', sound: 'sparkle' },
        m.day > 4 ? { t: 'spellbook', learn: m.id } : { t: 'spellbook', learn: m.id, glow: true },
        { t: 'say', who: 'OBOLON', text: `、、、{bati}が、『${m.name}』を、覚えた。` },
        { t: 'caption', text: `{bati}が『${m.name}』を覚えた` },
      ]);
    });
  }
  it('day 3: the ボイス魔法 in {bati}\'s chat (D04-S004) — M-R422: {bati} says it itself — before {bati}\'s 「なんでもいいから、つぶやいて！…」', () => {
    const steps = STORIES_NEW_HOMES[3].steps;
    const go = at(steps, '{name}の好きな食べ物、{food}のこと、しゃべっちゃおう！　それを、コロリンにするよ！');
    expect(steps.slice(go - 5, go)).toEqual([
      { t: 'set', key: MAKE_TOLD, value: 'true' },
      { t: 'se', sound: 'sparkle' },
      { t: 'spellbook', learn: 'voice', glow: true },
      { t: 'say', who: 'バティ', text: 'ボイス魔法を、覚えた！' },
      { t: 'caption', text: '{bati}が『ボイス魔法』を覚えた' },
    ]);
  });
  it('M-R389: no スペルブック on day 2 (it first appears on day 4)', () => {
    expect(STORIES_NEW_HOMES[2].steps.some((s) => s.t === 'spellbook')).toBe(false);
    expect(STORIES_NEW_HOMES[3].steps.filter((s) => s.t === 'spellbook').every((s) => 'glow' in s && s.glow)).toBe(true);
  });
  it('M-R389 / M-R401: day 4 (D05-S007) — the book appears after the first art, once, its telop, and is remembered', () => {
    const steps = STORIES_NEW_HOMES[4].steps;
    const scene = steps.findIndex((s) => s.t === 'scene' && s.id === 'D05-S007');
    const art = steps.findIndex((s, k) => k > scene && s.t === 'atelier');
    // M-R442: OBOLON hands it over after the first art; 〔書きこむ〕 writes the spell in
    const give = at(steps, '、、、受け取れ。');
    expect(give).toBeGreaterThan(art);
    const appear = steps.findIndex((s) => s.t === 'spellbook' && 'intro' in s && s.intro === 'appear');
    expect(steps[appear]).toMatchObject({ giver: 'obolon' });
    expect(appear).toBeGreaterThan(give);
    const write = steps.findIndex((s) => s.t === 'action' && s.label === '書きこむ');
    expect(write).toBeGreaterThan(at(steps, 'このスペル、いいね！　書きこもう！'));
    expect(steps[write + 1]).toMatchObject({ t: 'spellbook', intro: 'absorb' });
    expect(steps.filter((s) => s.t === 'spellbook' && 'intro' in s && s.intro === 'appear').length).toBe(1);
    expect(steps.some((s) => s.t === 'caption' && s.text === 'スペルブックを手に入れた')).toBe(true);
    expect(steps.some((s) => s.t === 'set' && s.key === SPELLBOOK_SHOWN)).toBe(true);
    expect(steps.some((s) => s.t === 'set' && s.key === 'f_spellbook')).toBe(true);
    expect(SPELLBOOK_APPEARS.length).toBeGreaterThan(0);
  });
});

describe('M-R388: a page of the スペルブック', () => {
  const sp = (id: string, kind: SavedSpell['kind'], at: number, starred = false): SavedSpell => ({ id, kind, name: id, tags: [], createdAt: new Date(at).toISOString(), usedAt: null, starred });
  it('its magic’s spells only, ★ on top, then newest first', () => {
    const all = [sp('a', 'art', 1), sp('b', 'art', 3), sp('c', 'song', 4), sp('d', 'art', 2, true), sp('e', 'look', 5)];
    expect(pageSpells(all, 'art').map((s) => s.id)).toEqual(['d', 'b', 'a']);
    expect(pageSpells(all, 'persona').map((s) => s.id)).toEqual(['e']);
    expect(pageSpells(all, 'radio')).toEqual([]);
    // M-R389: a lookup and a kororin's words are on the サーチ / ボイス pages
    expect(pageSpells([sp('q', 'lookup', 1), sp('k', 'voice', 2)], 'search').map((s) => s.id)).toEqual(['q']);
    expect(pageSpells([sp('q', 'lookup', 1), sp('k', 'voice', 2)], 'voice').map((s) => s.id)).toEqual(['k']);
  });
});
