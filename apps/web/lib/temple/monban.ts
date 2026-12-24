/**
 * MONBAN's words: plain Japanese, gentle, 1-2 short lines each (hiragana-heavy like the rest of the new world). The old dark line was 「お前は Obolo Order に招待されてここに来た」;
 * the tone is soft now (line 2 keeps its meaning). WORDING IS A PLACEHOLDER for the owner to approve.
 */
export const MONBAN_LINES = [
  'ようこそ。ここは けっしゃの ほんぶ だよ。',
  'きみは しょうたいされて、ここに きたんだね。',
  'まるい しるしの ところに いってみてね。ともだち・マナ・きまりが あるよ。',
] as const;
const KEY = 'obolo.temple.greeted';
/** true when the greeting was already shown in this browser session; marks it shown otherwise (a store that throws counts as shown: never nag) */
export function greetedOnce(store: Pick<Storage, 'getItem' | 'setItem'> | null | undefined): boolean {
  try { if (!store) return true; if (store.getItem(KEY) === '1') return true; store.setItem(KEY, '1'); return false; } catch { return true; }
}
