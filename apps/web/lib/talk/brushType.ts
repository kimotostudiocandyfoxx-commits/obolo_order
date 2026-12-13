/**
 * client 2026-12-13 — the 筆 (brush) chat style's typography:
 *  - phrases (文節) from BudouX (lib/story/phrases): a line breaks only between them — never inside a word, never between
 *    okurigana and its kanji, never a particle away from its word; 、。！？」… stay on the phrase before (never start a line)
 *  - the アニメ style's sizing (mangaType: kanji largest, katakana next, hiragana smallest), tuned for the brush font: the
 *    brush face's kana are already wide, so the steps are a little smaller than the manga bubbles'
 */
import { phraseBreaks } from '@/lib/story/phrases';

/** a hiragana a phrase may end on before another hiragana word (particles, te / ba forms) */
const PARTICLE_END = /[はがをにでともへのやかねよなてばさわ]/;
/** the characters that never start a line (they join the phrase before) */
const NO_START = /^[、。，．,.！？!?…‥）)」』】〉》ーっゃゅょァィゥェォッャュョぁぃぅぇぉ～〜]/;
/** the characters that never end a line (they join the phrase after) */
const NO_END = /[（(「『【〈《]$/;

/** the line's phrases, in order (joined, they give the line back) */
export function brushPhrases(text: string): string[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const chars = [...t];
  const cuts = phraseBreaks(t);
  const HIRA1 = /\p{Script=Hiragana}/u;
  // BudouX's model sometimes cuts inside a kana word (「おは｜よう」「いき｜たい」): a cut between two hiragana stays only
  // when the left side ends in a particle or a te/ba form; a space always ends a phrase (a latin or spaced line)
  const keep = (i: number) => {
    const a = chars[i];
    const b = chars[i + 1];
    if (b === undefined) return true;
    if (a === ' ') return true;
    if (HIRA1.test(a) && HIRA1.test(b)) return PARTICLE_END.test(a);
    return true;
  };
  const raw: string[] = [];
  let cur = '';
  chars.forEach((c, i) => {
    cur += c;
    if (((cuts.has(i) && keep(i)) || c === ' ') || i === chars.length - 1) {
      raw.push(cur);
      cur = '';
    }
  });
  // a phrase of two hiragana or fewer joins the next one when that starts with kana (「おは」+「よう」)
  for (let i = 0; i < raw.length - 1; i++) {
    if (/^\p{Script=Hiragana}{1,2}$/u.test(raw[i]) && /^[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(raw[i + 1])) {
      raw.splice(i, 2, raw[i] + raw[i + 1]);
      i--;
    }
  }
  // glue: a phrase starting with a no-start mark joins the one before; one ending with an opening bracket joins the next;
  // a phrase of one kana / one mark joins the one before (no stub left alone on a line)
  const out: string[] = [];
  for (const p of raw) {
    const last = out[out.length - 1];
    if (last !== undefined && (NO_START.test(p) || NO_END.test(last) || ([...p].length === 1 && !/\p{Script=Han}/u.test(p)))) out[out.length - 1] = last + p;
    else out.push(p);
  }
  // a space-separated word (latin) stays whole too: split nothing further
  return out;
}

const HAN = /\p{Script=Han}/u;
const HIRA = /\p{Script=Hiragana}/u;
const KATA = /[\p{Script=Katakana}ー]/u;
const BANG = /[！？!?]/;
const PUNCT = /[、。，．,.…‥「」『』（）()]/;

/** the size of each character kind (1 = the line's size): the アニメ order, tuned for the brush face */
export const BRUSH_SCALE = { han: 1.2, kata: 1.06, hira: 0.88, bang: 1.16, punct: 0.8, other: 1 } as const;
export type BrushKind = keyof typeof BRUSH_SCALE;
export const brushKindOf = (c: string): BrushKind => (HAN.test(c) ? 'han' : KATA.test(c) ? 'kata' : HIRA.test(c) ? 'hira' : BANG.test(c) ? 'bang' : PUNCT.test(c) ? 'punct' : 'other');

/** a phrase as runs of one size each (neighbouring characters of the same kind share a run) */
export function brushGlyphs(phrase: string): { text: string; scale: number; kind: BrushKind }[] {
  const out: { text: string; scale: number; k: BrushKind }[] = [];
  for (const c of phrase) {
    const k = brushKindOf(c);
    const last = out[out.length - 1];
    if (last && last.k === k) last.text += c;
    else out.push({ text: c, scale: BRUSH_SCALE[k], k });
  }
  return out.map(({ text, scale, k }) => ({ text, scale, kind: k }));
}
