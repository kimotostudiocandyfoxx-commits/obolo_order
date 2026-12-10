import { wordSpellBody, type SaveSpellBody, type SpellWordKind } from '@obolo/shared';

/**
 * M-R389 (client 2026-12-02) kept spells quietly in {bati}'s スペルブック (day 2's lookups, day 3's kororin words, day 4's
 * first art) so its pages were written before the book first appeared.
 * Story plan WP1 (M-R442, client 2026-12-10): the book is no longer one that keeps every spell by itself — the member
 * writes in the spells they like with 〔スペルブックに書きこむ〕 (AtelierChat). These calls now keep nothing; they stay so
 * the callers need not change.
 */
export function keepSpellQuietly(_body: SaveSpellBody | null, _test = false): void {
  // nothing is written by itself (M-R442)
}

/** words kept as a spell: a question {bati} looked up (サーチ魔法), the words a kororin was made of (ボイス魔法) — no longer (M-R442) */
export const keepWordSpell = (kind: SpellWordKind, words: string, test = false) => keepSpellQuietly(wordSpellBody(kind, words), test);
