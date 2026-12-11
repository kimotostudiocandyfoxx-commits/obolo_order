import { describe, expect, it } from 'vitest';
import { dragOf, levelTip, nameHints, quickIntentOf, recentAsks, rememberAsk, screenChips, withName, partnerSwap, bornPartners } from './assistUi';
import { cmdOfGo, popBack, pushBack, sendNav } from './assistNav';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('the {bati} button: the mic', () => {
  it('tips: too far from the mic, a noisy room — never while words come', () => {
    expect(levelTip({ ms: 2500, peak: 0.02, loudMs: 0, words: false })).toBe('quiet');
    expect(levelTip({ ms: 3000, peak: 0.9, loudMs: 2800, words: false })).toBe('noisy');
    expect(levelTip({ ms: 3000, peak: 0.02, loudMs: 0, words: true })).toBeNull();
    expect(levelTip({ ms: 900, peak: 0.02, loudMs: 0, words: false })).toBeNull();
  });
  it('drag: up locks, left throws away', () => {
    expect(dragOf(0, -90)).toBe('lock');
    expect(dragOf(-120, -10)).toBe('cancel');
    expect(dragOf(10, -20)).toBeNull();
  });
});

describe('the {bati} button: after hearing', () => {
  const people = [
    { id: 'c-mikie', name: 'MIKIE⭐︎DRILL', rel: 'dachi' as const },
    { id: 'c-ika', name: 'いかチョロ', rel: 'cast' as const },
  ];
  it('a misheard name offers the real one', () => {
    const h = nameHints('三木家ドリルの島', people);
    expect(h.map((x) => x.person.id)).toEqual(['c-mikie']);
    expect(withName('三木家ドリルの島', h[0].heard, 'MIKIE⭐︎DRILL')).toBe('MIKIE⭐︎DRILLの島');
    expect(nameHints('MIKIE⭐︎DRILLの島', people)).toEqual([]);
  });
  it('the keyboard chips and the recent asks', () => {
    expect(screenChips('mars', false)).toContain('マイシアターを開いて');
    expect(screenChips('mars', false)).toContain('使い方おしえて');
    expect(screenChips('venus', true)[0]).toBe('この人のプロフィール');
    const s = mem();
    rememberAsk('水星に行きたい', s);
    rememberAsk('戻って', s);
    rememberAsk('水星に行きたい', s);
    expect(recentAsks(s)).toEqual(['水星に行きたい', '戻って']);
  });
  it('the quick line fits the act', () => {
    expect(quickIntentOf('go')).toBe('go');
    expect(quickIntentOf('cannot')).toBe('sorry');
    expect(quickIntentOf('again')).toBe('ask');
  });
});

describe('the {bati} button: moving', () => {
  it('a command for a home not open yet waits; the back stack', () => {
    expect(sendNav('pluto', { kind: 'home' })).toBe(false);
    expect(cmdOfGo({ kind: 'go', planet: 'mercury', place: 'person', person: { id: 'x', name: 'X' } })).toEqual({ kind: 'place', personId: 'x', name: 'X' });
    pushBack({ planet: 'mars', cmd: { kind: 'home' } });
    expect(popBack()).toEqual({ planet: 'mars', cmd: { kind: 'home' } });
    expect(popBack()).toBeNull();
  });
});

describe('半月編: 〔相方を入れかえる〕 through {bati} (no Bati room any more)', () => {
  const two = [
    { id: 'b1', name: 'モチ', imageUrl: '/a.png', active: true },
    { id: 'h2', name: 'ルカ', imageUrl: '/b.png', active: false },
  ];
  it('one partner: never a swap', () => expect(partnerSwap('相方を入れかえて', [two[0]])).toBeNull());
  it('an unborn second (no picture / no name) does not count', () => expect(partnerSwap('相方を入れかえて', [two[0], { ...two[1], imageUrl: null }])).toBeNull());
  it.each(['相方を入れかえる', '相方を入れかえて', '相方交代', 'あいかたチェンジ', 'バティを交代して', 'ルカに交代して', 'ルカと話したい'])('%s → the other one', (t) =>
    expect(partnerSwap(t, two)).toEqual({ to: two[1], say: 'ルカに交代するね！' }),
  );
  it.each(['月にかえりたい', 'バティ、BGMかえて', '曲を変えて', 'ルカのプロフィール'])('%s → not a swap', (t) => expect(partnerSwap(t, two)).toBeNull());
  it('the chip only with two born', () => expect(bornPartners(two)).toHaveLength(2));
});
