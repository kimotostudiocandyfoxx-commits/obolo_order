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
