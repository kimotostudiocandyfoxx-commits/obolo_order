import { SLOT_JA, SLOT_NAMES, type EmotionSlots, type StickerPack, type StickerSet, type StickerSlot } from './stickers';
import type { Expr } from './adapter';

/** LAB ONLY — the OLD 8-still model, kept only for the mouth-flap experiment page (/lab/moon-chat-flap; lower priority, not extended): the stickers the experiment made (design/concepts/moon/stickers/run2, closed mouth), copied to public/lab/moonchat/stickers/<id>/<slot>.webp */
const HAVE: Record<string, string[]> = {
  e01: ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking'],
  e03: ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking'],
  e07: ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy'],
};
/** the emotions that have an ACCEPTED open-mouth picture (the sticker gate passed): the rest stay closed-only (scripts/make-flap-sets.py wrote them) */
export const OPENS: Record<string, string[]> = {
  e01: ['angry', 'happy', 'laugh', 'neutral', 'sad', 'shy', 'thinking'],
  e03: ['angry', 'happy', 'laugh', 'neutral', 'sad', 'thinking'],
  e07: ['happy', 'laugh', 'neutral', 'sad'],
};
export const labStickerSet = (id: string): StickerSet | null => {
  const have = HAVE[id];
  if (!have) return null;
  const slots: EmotionSlots = {};
  for (const s of SLOT_NAMES) if (have.includes(s)) slots[s] = `/lab/moonchat/stickers/${id}/${s}.webp`;
  return { id: `lab-${id}`, slots };
};

/** a pack of the 8 closed stills (with open-mouth pictures where accepted) */
export function labFlapPack(id: string): StickerPack | null {
  const set = labStickerSet(id);
  if (!set) return null;
  const slots: StickerSlot[] = SLOT_NAMES.filter((e) => !!set.slots[e]).map((e: Expr, i) => ({
    id: e,
    order: i,
    name: SLOT_JA[e],
    emotion: e,
    still: { kind: 'still' as const, url: set.slots[e] as string },
    ...(OPENS[id]?.includes(e) ? { openMouth: { raw: `/lab/moonchat/stickers/${id}/${e}.open.webp`, head: `/lab/moonchat/stickers/${id}/${e}.head.webp` } } : {}),
  }));
  return { id: set.id, slots };
}
