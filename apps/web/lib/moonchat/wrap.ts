/**
 * Line fixes for Japanese display lines (pure): the chat cuts a message into lines of at most `cpl` characters (chunks.ts); this makes sure
 *  - kinsoku: no line starts with 。、，．！？」』）ー… or a small kana (the character goes up to the end of the previous line),
 *  - no orphan: the last line is not 1-2 characters long when the whole text is longer (the previous line gives it a few characters, or they merge).
 * Joined, the lines still give the text back. A line is never longer than `cpl` + `extra` (extra = 0 unless the caller says its width has room).
 */
const NO_START = new Set([...'。、，．,.！？!?」』）】〕〉》ー〜…・：；ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ'.split('')]);
/** a line this short (or shorter) next to longer ones is an orphan */
const ORPHAN = 3;
export const startsBadly = (s: string): boolean => !!s && NO_START.has([...s][0]);
export function fixLines(lines: readonly string[], cpl: number, extra = 0): string[] {
  const out = lines.map((l) => [...l]);
  const slack = cpl + extra; // a line may take `extra` more characters than the cut (the duo bubble's width has that much room) when that saves an orphan or a mark at a line start
  // kinsoku, front to back
  for (let i = 1; i < out.length; i++) {
    while (out[i].length > 0 && NO_START.has(out[i][0])) {
      if (out[i - 1].length < slack) out[i - 1].push(out[i].shift() as string);
      else { const x = out[i - 1].pop() as string; if (NO_START.has(x)) { out[i - 1].push(x); break; } out[i].unshift(x); break; } // the previous line is full: its last character goes down with the mark
    }
  }
  // orphans: any line of 1-2 characters (when there is more text) joins its neighbour; the last line may also take a few characters from the previous one
  for (let i = out.length - 1; i >= 0 && out.length > 1; i--) {
    const cur = out[i];
    if (cur.length === 0 || cur.length > ORPHAN) continue;
    const prev = i > 0 ? out[i - 1] : null, next = i < out.length - 1 ? out[i + 1] : null;
    if (prev && prev.length + cur.length <= slack) { prev.push(...cur); out.splice(i, 1); }
    else if (next && next.length + cur.length <= slack && !NO_START.has(next[0] ?? '')) { next.unshift(...cur); out.splice(i, 1); }
    else if (prev && i === out.length - 1) {
      let k = Math.min(4 - cur.length, prev.length - 4);
      if (k > 0) { while (k < prev.length - 4 && NO_START.has(prev[prev.length - k])) k++; cur.unshift(...prev.splice(prev.length - k, k)); }
    }
  }
  return out.map((l) => l.join('')).filter((l) => l.length > 0);
}
