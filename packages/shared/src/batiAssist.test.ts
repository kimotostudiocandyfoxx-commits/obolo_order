import { describe, expect, it } from 'vitest';
import { BatiAssistBody, lineOf, matchPerson, nameKey, planetOnly, resolveCall, ruleAct, type AssistCtx, type AssistPersonIn } from './batiAssist';

const P = (id: string, name: string, rel: AssistPersonIn['rel'] = 'cast', reading?: string): AssistPersonIn => ({ id, name, rel, ...(reading ? { reading } : {}) });
const people: AssistPersonIn[] = [
  P('c-kimorin', 'KIMORIN⭐︎', 'dachi'),
  P('c-mikie', 'MIKIE⭐︎DRILL', 'dachi'),
  P('c-monban', 'MONBAN'),
  P('c-ika', 'いかチョロ'),
  P('c-bossg', 'ボスG'),
  P('c-sapon', 'サーぽん'),
  P('c-gari', 'ガリみ♡'),
  P('m-garigari', 'ガリガリ', 'member'),
  P('m-yuto1', 'ゆうと', 'dachi'),
  P('m-yuto2', 'ゆうと', 'member'),
  P('m-hana', 'はな', 'dachi'),
  P('c-ebi', 'えびすけ'),
];
const ctx = (over: Partial<AssistCtx> = {}): AssistCtx => ({ here: { planet: 'mars', viewing: null, nowPlaying: null }, recent: null, people, me: { id: 'me-1', name: 'ミナト' }, ...over });

describe('our own rules (no model call)', () => {
  it('a planet alone, long sounds and mishearings', () => {
    expect(planetOnly('すいせい')).toBe('mercury');
    expect(planetOnly('かせーー')).toBe('mars');
    expect(planetOnly('彗星行きたい')).toBe('mercury');
    expect(planetOnly('天王星つれてって')).toBe('uranus');
    expect(planetOnly('月に帰りたい')).toBe('moon');
    expect(planetOnly('かせぎたい')).toBeNull();
    expect(planetOnly('水星のみきえどりるの島')).toBeNull();
  });
  it('back words', () => {
    for (const t of ['戻って', 'やっぱやめた', '前の画面', '閉じて']) expect(ruleAct(t)).toEqual({ kind: 'back' });
    expect(ruleAct('ゲームしたい')).toBeNull();
  });
});

describe('names', () => {
  it('comparable keys', () => {
    expect(nameKey('サーポン')).toBe(nameKey('さーぽん'));
    expect(nameKey('はなちゃん')).toBe('はな');
    expect(nameKey('KIMORIN⭐︎')).toBe('kimorin');
  });
  it('readings, nicknames and mishearings of the cast', () => {
    for (const [said, id] of [
      ['みきえどりる', 'c-mikie'],
      ['三木家ドリル', 'c-mikie'],
      ['気持ちリン', 'c-kimorin'],
      ['キモリン', 'c-kimorin'],
      ['門番', 'c-monban'],
      ['イカ千代郎', 'c-ika'],
      ['ボスゴリ', 'c-bossg'],
      ['サーポン', 'c-sapon'],
      ['はなちゃん', 'm-hana'],
    ] as const) {
      const m = matchPerson(said, people);
      expect(m.kind, said).toBe('one');
      if (m.kind === 'one') expect(m.person.id, said).toBe(id);
    }
  });
  it('two people the name fits: ask', () => {
    expect(matchPerson('ガリ', people).kind).toBe('many');
    expect(matchPerson('ゆうと', people).kind).toBe('many');
  });
  it('nobody: none', () => {
    expect(matchPerson('ぜんぜんちがうひと', people).kind).toBe('none');
  });
});

describe('the model pick → what the app does', () => {
  it('someone\'s place on a named planet', () => {
    expect(resolveCall({ name: 'go', input: { planet: 'mercury', place: 'person', person: 'みきえどりる' } }, ctx())).toEqual({ kind: 'go', planet: 'mercury', place: 'person', person: { id: 'c-mikie', name: 'MIKIE⭐︎DRILL' } });
  });
  it('someone\'s place from the Moon: which planet', () => {
    const a = resolveCall({ name: 'go', input: { person: 'えびすけ' } }, ctx({ here: { planet: 'moon', viewing: null, nowPlaying: null } }));
    expect(a.kind).toBe('ask');
    if (a.kind === 'ask') expect(a.choices).toHaveLength(8);
  });
  it('your own room: here, or ask on the Moon', () => {
    expect(resolveCall({ name: 'go', input: { place: 'my' } }, ctx())).toEqual({ kind: 'go', planet: 'mars', place: 'my' });
    expect(resolveCall({ name: 'go', input: { place: 'my' } }, ctx({ here: { planet: 'moon', viewing: null, nowPlaying: null } })).kind).toBe('ask');
  });
  it('「この人」「さっきの人」「自分」', () => {
    expect(resolveCall({ name: 'open_profile', input: { person: 'この人' } }, ctx({ here: { planet: 'venus', viewing: 'c-ebi', nowPlaying: null } }))).toEqual({ kind: 'profile', person: { id: 'c-ebi', name: 'えびすけ' } });
    expect(resolveCall({ name: 'go', input: { planet: 'mercury', place: 'person', person: 'さっきの人' } }, ctx({ recent: 'c-monban' }))).toMatchObject({ kind: 'go', person: { id: 'c-monban' } });
    expect(resolveCall({ name: 'open_profile', input: { person: '自分' } }, ctx())).toEqual({ kind: 'profile', person: { id: 'me-1', name: 'ミナト' } });
  });
  it('anything off the list is a kind can\'t', () => {
    expect(resolveCall({ name: 'buy_mana', input: {} }, ctx())).toEqual({ kind: 'cannot' });
    expect(resolveCall({ name: 'go', input: { planet: 'earth' } }, ctx())).toEqual({ kind: 'cannot' });
  });
  it('lines are ours', () => {
    expect(lineOf({ kind: 'go', planet: 'mercury', place: 'person', person: { id: 'x', name: 'MIKIE⭐︎DRILL' } }).say).toBe('MIKIE⭐︎DRILLの島に行くね！');
    expect(lineOf({ kind: 'ask', choices: [] }).quick).toBe('again');
  });
  it('the body', () => {
    const b = BatiAssistBody.parse({ text: '水星行きたい' });
    expect(b.via).toBe('voice');
    expect(b.here.planet).toBeNull();
  });
});
