/**
 * Voice bank text → morae (client 2026-12-14: chat read aloud in the member's own voice at ¥0 a message).
 * Hiragana/katakana go straight to morae; っ is a stop, ー holds the vowel, punctuation makes pauses and phrase ends.
 * Characters with no reading here (kanji, latin, digits) become a stand-in mora picked from the character, so the
 * "cute" style still babbles in rhythm; real readings come from the server (kuromoji) — see voicebank.md.
 */
export type Mora =
  | { k: 'm'; m: string; vowel: Vowel; guess?: boolean }
  | { k: 'stop' }
  | { k: 'long' }
  | { k: 'pause'; ms: number; end?: 'statement' | 'question' | 'exclaim' };
export type Vowel = 'a' | 'i' | 'u' | 'e' | 'o' | 'n';

const SMALL = 'ゃゅょぁぃぅぇぉゎ';
const toHira = (c: string): string => {
  const n = c.codePointAt(0)!;
  return n >= 0x30a1 && n <= 0x30f6 ? String.fromCodePoint(n - 0x60) : c;
};
const ROWS: [string, Vowel][] = [
  ['あかさたなはまやらわがざだばぱぁゃゎ', 'a'],
  ['いきしちにひみりぎじぢびぴぃ', 'i'],
  ['うくすつぬふむゆるぐずづぶぷぅゅゔ', 'u'],
  ['えけせてねへめれげぜでべぺぇ', 'e'],
  ['おこそとのほもよろをごぞどぼぽぉょ', 'o'],
];
export function vowelOf(m: string): Vowel {
  if (m === 'ん') return 'n';
  const last = m[m.length - 1];
  for (const [s, v] of ROWS) if (s.includes(last)) return v;
  return 'a';
}
/** kana the bank can say (the stand-in morae for unknown characters come from here) */
export const GUESS = ['か', 'ぽ', 'り', 'む', 'て', 'に', 'さ', 'ろ', 'ぱ', 'み', 'の', 'ふ', 'た', 'ゆ', 'べ', 'こ'];

export function toMorae(text: string): Mora[] {
  const out: Mora[] = [];
  const chars = [...text.normalize('NFKC')].map(toHira);
  for (const c of chars) {
    const prev = out[out.length - 1];
    if (SMALL.includes(c) && prev?.k === 'm') {
      prev.m += c;
      prev.vowel = vowelOf(prev.m);
    } else if (c === 'っ') out.push({ k: 'stop' });
    else if (c === 'ー' || c === '〜' || c === '~') out.push({ k: 'long' });
    else if (/[ぁ-ゔ]/u.test(c)) out.push({ k: 'm', m: c, vowel: vowelOf(c) });
    else if ('、,，'.includes(c)) out.push({ k: 'pause', ms: 150 });
    else if ('。.．'.includes(c)) out.push({ k: 'pause', ms: 280, end: 'statement' });
    else if ('？?'.includes(c)) out.push({ k: 'pause', ms: 280, end: 'question' });
    else if ('！!'.includes(c)) out.push({ k: 'pause', ms: 260, end: 'exclaim' });
    else if (/\s/u.test(c)) {
      if (prev && prev.k !== 'pause') out.push({ k: 'pause', ms: 70 });
    } else if (/[\p{L}\p{N}]/u.test(c)) {
      const g = GUESS[(c.codePointAt(0)! * 7) % GUESS.length];
      // a kanji usually reads as about two morae
      const n = /\p{Script=Han}/u.test(c) ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const gi = GUESS[(c.codePointAt(0)! * 7 + i * 5) % GUESS.length] ?? g;
        out.push({ k: 'm', m: gi, vowel: vowelOf(gi), guess: true });
      }
    }
  }
  if (out.length && out[out.length - 1].k !== 'pause') out.push({ k: 'pause', ms: 200, end: 'statement' });
  return out;
}
