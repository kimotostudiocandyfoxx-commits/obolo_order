import { SLOT_NAMES, type EmotionSlots, type StickerSet } from './stickers';

/** LAB ONLY: the stickers the experiment made (design/concepts/moon/stickers/run2, closed mouth), copied to public/lab/moonchat/stickers/<id>/<slot>.webp */
const HAVE: Record<string, string[]> = {
  e01: ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking'],
  e03: ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking'],
  e07: ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy'],
};
export const labStickerSet = (id: string): StickerSet | null => {
  const have = HAVE[id];
  if (!have) return null;
  const slots: EmotionSlots = {};
  for (const s of SLOT_NAMES) if (have.includes(s)) slots[s] = `/lab/moonchat/stickers/${id}/${s}.webp`;
  return { id: `lab-${id}`, slots };
};
