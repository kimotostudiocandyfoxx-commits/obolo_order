/**
 * Fan words (uchiwa): 2-4 characters fit one line; longer words (お取り寄せ, ファンアート, 推しグッズ) go on two lines, split where the
 * script changes (kana / katakana / kanji) nearest the middle, else in the middle. Pure (fanText.test.ts).
 */
const kind = (c: string) => (/[\u3041-\u309f]/.test(c) ? 'h' : /[\u30a0-\u30ff\uff70]/.test(c) ? 'k' : /[\u4e00-\u9fff\u3005]/.test(c) ? 'c' : 'o');
export function fanLines(word: string, maxOne = 4): string[] {
  const ch = [...word];
  if (ch.length <= maxOne) return [word];
  const mid = ch.length / 2;
  let best = Math.ceil(mid), bd = 1e9;
  for (let i = 1; i < ch.length; i++) {
    // a hiragana tail (okurigana) stays with the word before it
    if (kind(ch[i]) === kind(ch[i - 1]) || ch[i] === 'ー' || kind(ch[i]) === 'h') continue;
    const d = Math.abs(i - mid);
    // a split leaving one character alone is a poor one
    if (i < 2 || ch.length - i < 2) continue;
    if (d < bd) (bd = d), (best = i);
  }
  if (bd > 1.01) best = Math.ceil(mid);
  return [ch.slice(0, best).join(''), ch.slice(best).join('')];
}

/**
 * the fan word's layout: ONE line whenever it reads well (the font shrinks a little first; 'K-Pop', 'ラーメン' stay on one line), two
 * lines only for a long word that would get too small on one. measure(text, fontPx) = its width in px; maxW = the face's usable
 * width, ry = the face's half height (px).
 */
export function fanFit(word: string, measure: (text: string, fs: number) => number, maxW: number, ry: number): { lines: string[]; fs: number } {
  const MIN = 14;
  const fitOne = (lines: string[], cap: number) => {
    const w = Math.max(...lines.map((l) => measure(l, cap)));
    return Math.max(MIN, Math.floor(cap * Math.min(1, maxW / Math.max(1, w))));
  };
  const one = fitOne([word], ry * 0.85);
  const ch = [...word];
  if (ch.length <= 4 || one >= ry * 0.5) return { lines: [word], fs: one };
  const two = fanLines(word, ch.length - 1);
  if (two.length < 2) return { lines: [word], fs: one };
  const fs2 = fitOne(two, ry * 0.6);
  return fs2 > one ? { lines: two, fs: fs2 } : { lines: [word], fs: one };
}
