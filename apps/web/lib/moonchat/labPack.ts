import { SLOT_JA, SLOT_NAMES, type EmotionSlots, type StickerPack, type StickerSet, type StickerSlot } from './stickers';
import type { Expr } from './adapter';

/** LAB ONLY: the stickers the experiment made (design/concepts/moon/stickers/run2, closed mouth), copied to public/lab/moonchat/stickers/<id>/<slot>.webp */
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

const MOTION_BASE = '/lab/motion-stickers/';
/** LAB ONLY: the motion-sticker samples (until the default ones for e01 exist: public/lab/motion-stickers/sample-sheet.webp, 6x4 of 256x384, 2 s) */
export const MOTION_SLOTS: { id: string; name: string; loop: boolean }[] = [{ id: 'm01', name: 'うごく', loop: false }, { id: 'm02', name: 'くりかえし', loop: true }];

/** a pack for a lab friend: the 8 closed stickers (with open-mouth pictures where accepted) and, for e01, two motion stickers */
export function labPack(id: string): StickerPack | null {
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
  if (id === 'e01') {
    MOTION_SLOTS.forEach((m, k) => slots.push({ id: m.id, order: slots.length + k, name: m.name, emotion: 'happy', kind: 'motion', still: { kind: 'still', url: `${MOTION_BASE}sample-poster.webp` }, motion: { url: `${MOTION_BASE}sample-sheet.webp`, frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: m.loop } }));
  }
  return { id: set.id, slots };
}
