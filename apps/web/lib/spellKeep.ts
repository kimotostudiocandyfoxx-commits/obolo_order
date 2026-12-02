import { wordSpellBody, type SaveSpellBody, type SpellWordKind } from '@obolo/shared';
import { getApi, tokenStore } from '@/lib/api';

/**
 * M-R389 (client 2026-12-02): a spell kept quietly in {bati}'s スペルブック — before the book is there (day 2's lookups,
 * day 3's kororin words, day 4's first art), so its pages are already written when it first appears (D05-S007). Nothing
 * is said or shown. Only for a signed-in member on the real API (the review page's guest has no book), never on a test.
 */
export function keepSpellQuietly(body: SaveSpellBody | null, test = false): void {
  if (!body || test) return;
  if ((process.env.NEXT_PUBLIC_API_URL ?? '').trim() && !tokenStore.get()) return;
  void getApi()
    .saveSpell(body)
    .catch(() => undefined);
}

/** words kept as a spell: a question {bati} looked up (サーチ魔法), the words a kororin was made of (ボイス魔法) */
export const keepWordSpell = (kind: SpellWordKind, words: string, test = false) => keepSpellQuietly(wordSpellBody(kind, words), test);
