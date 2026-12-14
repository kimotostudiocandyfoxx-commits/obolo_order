import { describe, expect, it } from 'vitest';
import { BANK_STYLE } from '@obolo/shared';
import { mouthOf, plan2, type BankIndex2, type U } from './bank2';

const D = { pitch: BANK_STYLE.key, speed: BANK_STYLE.tempo };

const u = (s: number, d = 0.12, lastVm?: number): U[] => [lastVm == null ? [s, d, 1] : [s, d, 1, lastVm]];
const bank: Pick<BankIndex2, 'vcv' | 'tails' | 'plain' | 'words'> = {
  vcv: { '#|か': u(1), 'a|わ': u(2), 'a|い': u(3), 'i|い': u(4), 'o|ね': u(5), '#|ね': u(6) },
  tails: { a: u(10, 0.08), i: u(11, 0.08), e: u(12, 0.08), o: u(13, 0.08) },
  plain: { か: u(20), わ: u(21), い: u(22), ね: u(23), よ: u(24), ー: u(25) },
  words: { ありがとー: u(30, 0.6, 0.5), よ: u(31, 0.2) },
};

describe('声のバンク v2: the line laid out', () => {
  it('uses a whole word where it matches (the reading’s long-vowel spelling)', () => {
    const p = plan2(bank, { kana: 'アリガトー。' }, D);
    expect(p.segs[0]).toMatchObject({ mora: 'ありがとー', xf: 0, end: true });
  });
  it('joins morae inside vowels (VCV units chosen by the previous vowel) and keeps onsets', () => {
    const p = plan2(bank, { kana: 'カワイイ' }, D);
    const ms = p.segs.map((s) => s.mora);
    expect(ms.slice(0, 4)).toEqual(['か', 'わ', 'い', 'い']);
    expect(p.segs[0].xf).toBe(0); // the first onset is never crossfaded
    expect(p.segs[1].xf).toBeGreaterThan(0); // わ starts inside か's vowel
    expect(p.segs[p.segs.length - 1].end).toBe(true); // a tail closes the line
  });
  it('a one-mora word only right before a pause', () => {
    const p = plan2(bank, { kana: 'ヨ。' }, D);
    expect(p.segs[0]).toMatchObject({ mora: 'よ', s: 31 });
  });
  it('rises at a question and keeps time in order', () => {
    const a = plan2(bank, { kana: 'カワ。' }, D);
    const q = plan2(bank, { kana: 'カワ？' }, D);
    const lastVoiced = (p: typeof a) => p.segs.filter((s) => s.mora).slice(-1)[0];
    expect(lastVoiced(q).rate).toBeGreaterThan(lastVoiced(a).rate);
    for (let i = 1; i < q.segs.length; i++) expect(q.segs[i].at).toBeGreaterThan(q.segs[i - 1].at);
  });
  it('the member’s pitch moves every unit; faster speed makes the line shorter', () => {
    const lo = plan2(bank, { kana: 'カワイイネ、カワ。' }, { pitch: BANK_STYLE.key - 2, speed: 1 });
    const hi = plan2(bank, { kana: 'カワイイネ、カワ。' }, { pitch: BANK_STYLE.key + 2, speed: 1.6 });
    expect(hi.segs[0].rate).toBeGreaterThan(lo.segs[0].rate);
    expect(hi.total).toBeLessThan(lo.total);
  });
  it('gives the mouth a vowel for every unit', () => {
    const p = plan2(bank, { kana: 'カワイイ' }, D);
    const m = mouthOf(p);
    expect(m).toHaveLength(p.segs.length);
    expect(m[0].vowel).toBe('a');
  });
});
