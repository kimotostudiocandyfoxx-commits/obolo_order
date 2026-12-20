import type { Expr } from './adapter';

/**
 * The speaker's LOOK is a mapping emotion slot -> sticker, stored per user and chosen by the SPEAKER (the receiver sees the speaker's
 * choices). A slot holds a closed-mouth and an open-mouth picture; the lip flap is closed <-> open at the lip track's timings, and the code
 * adds a light bob, sway, pop-zoom and the flat marks on top. Effects are NOT user-customisable. Every frame of every slot must share ONE
 * canvas and framing: the 512x768 chibi art's (figure standing on the bottom edge), so slots can be exchanged without moving the figure.
 *
 * Fallback chain: the emotion's slot -> `neutral` -> the original flat chibi (+ vector mouth), i.e. `resolveFrame` returns null.
 */
export type StickerFrame = { closed: string; open: string };
/** the 8 slots a speaker may fill (the mood rules pick one per line: lib/moonchat/adapter) */
export type EmotionSlots = Partial<Record<Expr, StickerFrame>>;
export const SLOT_NAMES: readonly Expr[] = ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking'];
export type StickerSet = { id: string; slots: EmotionSlots };

/** a mouth opening at or above this shows the open picture (the lip track's openness, 0..1) */
export const OPEN_AT = 0.3;

/** the slot's frame, else neutral's, else null (= show the original chibi) */
export const resolveFrame = (slots: EmotionSlots | null | undefined, expr: Expr): StickerFrame | null => slots?.[expr] ?? slots?.neutral ?? null;
/** which picture to show now (null = the original chibi) */
export const pickFrame = (slots: EmotionSlots | null | undefined, expr: Expr, open: number): string | null => {
  const f = resolveFrame(slots, expr);
  return f ? (open >= OPEN_AT ? f.open : f.closed) : null;
};
/** every picture of the set, once (to preload them: a swap must never wait for the network) */
export const stickerUrls = (slots: EmotionSlots | null | undefined): string[] => [...new Set(Object.values(slots ?? {}).flatMap((f) => (f ? [f.closed, f.open] : [])))];
/** the slots a speaker has really filled */
export const filledSlots = (slots: EmotionSlots | null | undefined): Expr[] => SLOT_NAMES.filter((e) => !!slots?.[e]);
/** a set is usable only with a neutral slot (every other slot falls back to it) */
export const usable = (s: StickerSet | null | undefined): s is StickerSet => !!s?.slots.neutral;

/** PLUMBING DEMO ONLY (?stickers=demo): every slot is the same flat chibi picture, so the swap path can be seen before real sets exist */
export function demoStickerSet(id: string): StickerSet {
  const f = { closed: `/lab/chibi2d/${id}.webp`, open: `/lab/chibi2d/${id}.webp` };
  return { id: `demo-${id}`, slots: { neutral: f, happy: f, surprised: f } };
}
