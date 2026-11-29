// the plain parser and the Japanese model only — budoux's main entry pulls in its HTML processor, which touches `window`
// at import and broke the server render of every story page (found 2026-11-29)
import { Parser } from 'budoux/module/parser.js';
import { model as jaModel } from 'budoux/module/data/models/ja.js';

/**
 * Where a Japanese line may wrap (client 2026-11-29: two- and three-line bubbles broke in the middle of words). BudouX
 * splits a sentence into phrases (文節); the bubbles allow a line break only between them (`word-break: keep-all`
 * with a <wbr> after each phrase), so 「、、、宇宙へ、行こう。」 never leaves 「う。」 alone on a line.
 */
const parser = new Parser(jaModel);
const cache = new Map<string, Set<number>>();

/** indices (in code points of `text`) after which a line may break */
export function phraseBreaks(text: string): Set<number> {
  const hit = cache.get(text);
  if (hit) return hit;
  const out = new Set<number>();
  let at = 0;
  for (const line of text.split('\n')) {
    for (const p of parser.parse(line)) {
      at += [...p].length;
      out.add(at - 1);
    }
    at += 1; // the newline itself
  }
  if (cache.size > 400) cache.clear();
  cache.set(text, out);
  return out;
}
