import type { SpellTag, SpellView } from '@obolo/shared';

/**
 * Client 2026-12-09: the × on a spell charm takes exactly that word off. It goes the same way as saying
 * 「〇〇を外して」 (the member's line in the talk, then a changed spell, {bati}'s 「スペルを、こう変えた。」 and the price again)
 * — but the words are not read again: saying 「声を外して」 would also take 「やさしい歌声」, the × takes only its own charm.
 */

/** the words the member is shown to have said for a ×: 「〇〇」を外して */
export const removeSaid = (t: SpellTag) => `${t.ja}を外して`;

/** a spell keeps at least one word (the last charm has no ×) */
export const canRemoveTag = (tags: SpellTag[]) => tags.length > 1;

/** the spell with exactly this charm taken off (null: not in the spell, or the last one) */
export function spellWithout(tags: SpellTag[], t: SpellTag): SpellView | null {
  if (!canRemoveTag(tags) || !tags.some((x) => x.en === t.en)) return null;
  return { tags: tags.filter((x) => x.en !== t.en), added: [], removed: [t] };
}
