import { describe, expect, it } from 'vitest';
import {
  applyVoiceFixes,
  diffPieces,
  joinPieces,
  fixRules,
  freeCandidates,
  inScript,
  learnFix,
  mergeFixPairs,
  parseFixCommand,
  readFixPairs,
  VOICE_FIX_PAIRS_MAX,
  wordAt,
  type VoiceFixPair,
} from './voiceFix';

const fix = (text: string, pairs: VoiceFixPair[] = [], names = [] as { name: string; reading?: string | null }[], bati?: string) => applyVoiceFixes(text, fixRules(pairs, names, bati)).text;

describe('app dictionary (free, always on)', () => {
  it('puts the app words right', () => {
    expect(fix('転りんに会いたい')).toBe('コロリンに会いたい');
    expect(fix('ころりんとぶるーなで遊ぶ')).toBe('コロリンとブルーナで遊ぶ');
    expect(fix('きもりんのスペルを見た')).toBe('KIMORIN⭐︎のスペルを見た');
    expect(fix('みきえドリルのレッスン')).toBe('MIKIE⭐︎DRILLのレッスン');
  });
  it('leaves words that are already right, and longer words alone', () => {
    expect(fix('コロリンに会いたい')).toBe('コロリンに会いたい');
    expect(fix('コロリンゴ')).toBe('コロリンゴ');
    expect(fix('まなぶ')).toBe('まなぶ');
  });
  it('mends the member names and their Bati name', () => {
    const names = [{ name: 'ユウキ' }, { name: '星組', reading: 'ほしぐみ' }];
    expect(fix('ゆうきとほしぐみで話そう', [], names)).toBe('ユウキと星組で話そう');
    expect(fix('ぴのこ、聞いて', [], [], 'ピノコ')).toBe('ピノコ、聞いて');
  });
  it('reports where each change landed', () => {
    const r = applyVoiceFixes('あの転りん', fixRules());
    expect(r.changes).toEqual([{ at: 2, from: '転りん', to: 'コロリン' }]);
  });
});

describe('learned pairs', () => {
  it('apply next time, ahead of the app words', () => {
    const p = learnFix([], '転りん', 'コロちゃん', 1);
    expect(fix('転りんだ', p)).toBe('コロちゃんだ');
    expect(fix('橋をわたる', learnFix([], '橋', '箸', 1))).toBe('箸をわたる');
  });
  it('count again and replace a changed mind', () => {
    let p = learnFix([], 'a', 'b', 1);
    p = learnFix(p, 'a', 'b', 2);
    expect(p).toEqual([{ from: 'a', to: 'b', n: 2, at: 2 }]);
    p = learnFix(p, 'a', 'c', 3);
    expect(p).toEqual([{ from: 'a', to: 'c', n: 1, at: 3 }]);
    expect(learnFix(p, 'x', 'x')).toBe(p);
  });
  it('merge device and server: later choice wins, same choice keeps the larger count', () => {
    const dev: VoiceFixPair[] = [{ from: 'a', to: 'b', n: 3, at: 10 }, { from: 'c', to: 'd', n: 1, at: 5 }];
    const srv: VoiceFixPair[] = [{ from: 'a', to: 'b', n: 5, at: 8 }, { from: 'c', to: 'e', n: 2, at: 9 }, { from: 'f', to: 'g', n: 1, at: 1 }];
    const m = mergeFixPairs(dev, srv);
    expect(m.find((x) => x.from === 'a')).toEqual({ from: 'a', to: 'b', n: 5, at: 10 });
    expect(m.find((x) => x.from === 'c')?.to).toBe('e');
    expect(m).toHaveLength(3);
  });
  it('stay within the cap, least used first out', () => {
    let p: VoiceFixPair[] = [];
    for (let i = 0; i < VOICE_FIX_PAIRS_MAX + 20; i++) p.push({ from: `w${i}`, to: `x${i}`, n: i === 3 ? 50 : 1, at: i });
    p = mergeFixPairs(p, []);
    expect(p).toHaveLength(VOICE_FIX_PAIRS_MAX);
    expect(p.some((x) => x.from === 'w3')).toBe(true);
    expect(p.some((x) => x.from === 'w0')).toBe(false);
  });
  it('read safely from storage', () => {
    expect(readFixPairs('not json')).toEqual([]);
    expect(readFixPairs([{ from: 'a', to: 'a' }, { from: 1 }, { from: 'q', to: 'r' }])).toEqual([{ from: 'q', to: 'r', n: 1, at: 0 }]);
  });
});

describe('candidates', () => {
  const dict: Record<string, string[]> = { はし: ['橋', '端', '箸'], きょう: ['今日', '京'] };
  const readingsOf = (w: string) => Object.entries(dict).filter(([, ws]) => ws.includes(w)).map(([r]) => r);
  const wordsOf = (r: string) => dict[r] ?? [];
  it('learned first, then dictionary, then ひらがな/カタカナ, never the word itself', () => {
    const pairs = [{ from: '橋', to: '箸', n: 2, at: 1 }];
    expect(freeCandidates('橋', { pairs, readingsOf, wordsOf })).toEqual(['箸', '端', 'はし', 'ハシ']);
  });
  it('kana words look up their own reading', () => {
    expect(freeCandidates('きょう', { readingsOf, wordsOf })).toEqual(['今日', '京', 'キョウ']);
    expect(freeCandidates('キョウ', { readingsOf, wordsOf })).toEqual(['今日', '京', 'きょう']);
  });
  it('unknown kanji gives only learned choices', () => {
    expect(freeCandidates('謎', { readingsOf, wordsOf })).toEqual([]);
  });
  it('script mending', () => {
    expect(inScript('橋', 'kata', readingsOf)).toBe('ハシ');
    expect(inScript('ころりん', 'kata')).toBe('コロリン');
  });
});

describe('spoken commands', () => {
  it('pick by number', () => {
    expect(parseFixCommand('2番')).toEqual({ kind: 'pick', n: 2 });
    expect(parseFixCommand('にばん')).toEqual({ kind: 'pick', n: 2 });
    expect(parseFixCommand('３番で')).toEqual({ kind: 'pick', n: 3 });
    expect(parseFixCommand('1')).toEqual({ kind: 'pick', n: 1 });
  });
  it('replace and script', () => {
    expect(parseFixCommand('転りんじゃなくてコロリン')).toEqual({ kind: 'replace', from: '転りん', to: 'コロリン' });
    expect(parseFixCommand('橋ではなく箸')).toEqual({ kind: 'replace', from: '橋', to: '箸' });
    expect(parseFixCommand('ころりんはカタカナ')).toEqual({ kind: 'script', word: 'ころりん', script: 'kata' });
    expect(parseFixCommand('猫をひらがなで')).toEqual({ kind: 'script', word: '猫', script: 'hira' });
  });
  it('ordinary words are not commands', () => {
    expect(parseFixCommand('今日は晴れ')).toBeNull();
    expect(parseFixCommand('二人で行こう')).toBeNull();
    expect(parseFixCommand('')).toBeNull();
  });
});

describe('wordAt', () => {
  it('finds the word around a caret or keeps a stretch', () => {
    expect(wordAt('転りんに会う', { a: 1, b: 1 })).toEqual({ a: 0, b: 1 });
    expect(wordAt('コロリンに会う', { a: 2, b: 2 })).toEqual({ a: 0, b: 4 });
    expect(wordAt('abc', { a: 2, b: 0 })).toEqual({ a: 0, b: 2 });
  });
});

describe('AI sentence mending shown as pieces', () => {
  it('marks only the changed stretches, each can be put back', () => {
    const p = diffPieces('転りんと橋で食べた', 'コロリンと箸で食べた');
    expect(p.filter((x) => 'was' in x)).toEqual([{ was: '転りん', now: 'コロリン' }, { was: '橋', now: '箸' }]);
    expect(joinPieces(p)).toBe('コロリンと箸で食べた');
    const second = p.findIndex((x) => 'was' in x && x.was === '橋');
    expect(joinPieces(p, new Set([second]))).toBe('コロリンと橋で食べた');
    expect(diffPieces('同じ', '同じ')).toEqual([{ same: '同じ' }]);
  });
});
