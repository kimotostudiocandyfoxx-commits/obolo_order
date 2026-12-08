/**
 * client 2026-12-08 — 演出 typography in a talk's bubbles:
 *  - つよめ ('manga'): manga-style — kanji big, hiragana small, katakana a little big, ！？ big and tilted; some words
 *    moved by what they mean (shake, bounce, glow, impact, sparkle)
 *  - ふつう ('mild'): the same, gentler (smaller steps, the word effects only on the strongest words)
 *  - ひかえめ: none (the bubble as it was)
 * Readability first: no part below 0.86em of the bubble's size (≥ 13 px), at most two moved words a bubble, nothing
 * moves with reduced motion. Pure: TalkScene draws the runs.
 */
export type TypeLevel = 'manga' | 'mild';
export type WordFx = 'shake' | 'bounce' | 'glow' | 'impact' | 'sparkle';
export type Run = { text: string; scale: number; weight: number; tilt?: number; fx?: WordFx };

/** the words moved by what they mean (the strongest first; 'mild' keeps only `strong` ones) */
const WORDS: { re: RegExp; fx: WordFx; strong?: boolean }[] = [
  { re: /ゆるさん|許さん|ゆるさない|最悪|ムカつく|むかつく|怒|こわ[いっ]|ふざけ/, fx: 'shake', strong: true },
  { re: /ドーン|どーん|バーン|ばーん|ガーン|がーん|ズドン|まじで|マジで|本当に|ほんとに/, fx: 'impact', strong: true },
  { re: /やった|すご[いー]|最高|さいこう|わーい|やったー|天才|神|勝った|できた/, fx: 'bounce', strong: true },
  { re: /好き|すき|ありがと[うー]?|大好き|うれし[いー]|きれい|綺麗|やさし/, fx: 'glow' },
  { re: /キラキラ|きらきら|かわい[いー]|星|月|魔法|まほう|ふしぎ|奇跡/, fx: 'sparkle' },
];

const HAN = /\p{Script=Han}/u;
const HIRA = /\p{Script=Hiragana}/u;
const KATA = /[\p{Script=Katakana}ー]/u;
const BANG = /[！？!?]/;

const kindOf = (c: string) => (HAN.test(c) ? 'han' : KATA.test(c) ? 'kata' : HIRA.test(c) ? 'hira' : BANG.test(c) ? 'bang' : 'other');

const SCALE: Record<TypeLevel, Record<string, { scale: number; weight: number; tilt?: number }>> = {
  manga: { han: { scale: 1.3, weight: 900 }, kata: { scale: 1.1, weight: 800 }, hira: { scale: 0.88, weight: 700 }, bang: { scale: 1.45, weight: 900, tilt: 8 }, other: { scale: 1, weight: 700 } },
  mild: { han: { scale: 1.12, weight: 800 }, kata: { scale: 1.04, weight: 700 }, hira: { scale: 0.94, weight: 700 }, bang: { scale: 1.18, weight: 800, tilt: 4 }, other: { scale: 1, weight: 700 } },
};

/** the bubble's words as runs of one size each, with the moved words marked (at most two) */
export function mangaRuns(text: string, level: TypeLevel): Run[] {
  // the moved words' spans first
  const marks: { a: number; b: number; fx: WordFx }[] = [];
  for (const w of WORDS) {
    if (level === 'mild' && !w.strong) continue;
    const re = new RegExp(w.re.source, 'gu');
    for (let m = re.exec(text); m && marks.length < 2; m = re.exec(text)) {
      const a = m.index;
      const b = a + m[0].length;
      if (!marks.some((x) => a < x.b && b > x.a)) marks.push({ a, b, fx: w.fx });
    }
    if (marks.length >= 2) break;
  }
  const out: Run[] = [];
  const chars = [...text];
  let pos = 0;
  for (const c of chars) {
    const fx = marks.find((x) => pos >= x.a && pos < x.b)?.fx;
    const s = SCALE[level][kindOf(c)];
    const last = out[out.length - 1];
    if (last && last.scale === s.scale && last.weight === s.weight && last.fx === fx && last.tilt === s.tilt) last.text += c;
    else out.push({ text: c, scale: s.scale, weight: s.weight, ...(s.tilt ? { tilt: s.tilt } : {}), ...(fx ? { fx } : {}) });
    pos += c.length;
  }
  return out;
}

/**
 * The bubble's shape by the mood (when the words gave none): shouting spiky (the burst), nervous wobbly, thinking a
 * cloud, excitement a burst, gentle soft and round.
 */
export type MoodShape = 'burst' | 'wobble' | 'cloud' | 'soft';
export function moodShape(mood: string, level: TypeLevel): MoodShape | null {
  if (mood === 'awkward' || mood === 'fail') return 'wobble';
  if (mood === 'moved' || mood === 'calm') return 'soft';
  if (level === 'manga' && (mood === 'surprise' || mood === 'shock' || mood === 'angry' || mood === 'celebrate')) return 'burst';
  return null;
}
