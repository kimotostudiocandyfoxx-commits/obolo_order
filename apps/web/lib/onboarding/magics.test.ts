import { describe, expect, it } from 'vitest';
import { MAGICS, type SavedSpell } from '@obolo/shared';
import { STORIES_NEW_HOMES } from './stories';
import { MAKE_TOLD } from './workshop';
import { pageSpells } from '@/components/bati/SpellBook';
import type { Step } from './script';

const at = (steps: Step[], text: string) => steps.findIndex((s) => s.t === 'say' && s.text === text);

describe('M-R387: {bati} learns one magic on each planet', () => {
  for (const m of MAGICS.filter((x) => x.day >= 4)) {
    it(`day ${m.day}: 『${m.name}』 right after OBOLON's 「ついに、${m.makes}を、作れるようになる。」`, () => {
      const steps = STORIES_NEW_HOMES[m.day].steps;
      const teach = at(steps, `、、、{name}は、ついに、${m.makes}を、作れるようになる。`);
      expect(teach).toBeGreaterThan(0);
      expect(steps.slice(teach + 1, teach + 6)).toEqual([
        { t: 'set', key: MAKE_TOLD, value: 'true' },
        { t: 'se', sound: 'sparkle' },
        { t: 'spellbook', learn: m.id },
        { t: 'say', who: 'OBOLON', text: `、、、{bati}が、『${m.name}』を、覚えた。` },
        { t: 'caption', text: `{bati}が『${m.name}』を覚えた` },
      ]);
    });
  }
  it('day 3: the ボイス魔法 at the Moon water bowl (D04-S004), before 「さっそく、コロリンを作ろう！」', () => {
    const steps = STORIES_NEW_HOMES[3].steps;
    const go = at(steps, 'さっそく、コロリンを作ろう！');
    expect(steps.slice(go - 6, go)).toEqual([
      { t: 'set', key: MAKE_TOLD, value: 'true' },
      { t: 'se', sound: 'sparkle' },
      { t: 'spellbook', learn: 'voice' },
      { t: 'say', who: 'OBOLON', text: '、、、{bati}が、『ボイス魔法』を、覚えた。' },
      { t: 'say', who: 'OBOLON', text: '声を、、、歌う玉に、変える魔法だ。' },
      { t: 'caption', text: '{bati}が『ボイス魔法』を覚えた' },
    ]);
  });
  it('day 2: {bati} gets the スペルブック after the サーチ魔法 is told, before its chat', () => {
    const steps = STORIES_NEW_HOMES[2].steps;
    const ask = at(steps, '試しに、どんなことでもいい。{bati}に、聞いてみろ。');
    const book = steps.findIndex((s) => s.t === 'spellbook');
    const chat = steps.findIndex((s) => s.t === 'batitalk');
    expect(book).toBeGreaterThan(ask);
    expect(book).toBeLessThan(chat);
    expect(steps[book]).toEqual({ t: 'spellbook' });
  });
});

describe('M-R388: a page of the スペルブック', () => {
  const sp = (id: string, kind: SavedSpell['kind'], at: number, starred = false): SavedSpell => ({ id, kind, name: id, tags: [], createdAt: new Date(at).toISOString(), usedAt: null, starred });
  it('its magic’s spells only, ★ on top, then newest first', () => {
    const all = [sp('a', 'art', 1), sp('b', 'art', 3), sp('c', 'song', 4), sp('d', 'art', 2, true), sp('e', 'look', 5)];
    expect(pageSpells(all, 'art').map((s) => s.id)).toEqual(['d', 'b', 'a']);
    expect(pageSpells(all, 'persona').map((s) => s.id)).toEqual(['e']);
    expect(pageSpells(all, 'radio')).toEqual([]);
  });
});
