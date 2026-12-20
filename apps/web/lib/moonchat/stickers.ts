import type { Expr } from './adapter';

/**
 * The speaker's LOOK is a mapping emotion slot -> ONE closed-mouth sticker image, stored per user and chosen by the SPEAKER (the receiver
 * sees the speaker's choice, carried in the message meta). 8 images per user. There is no open-mouth picture and no lip flap (owner
 * 12/20: it looked wrong); the lip track only drives the bob / pulse rhythm. Effects are NOT user-customisable. Every image must share ONE
 * canvas and framing: the 512x768 chibi art's (figure standing on the bottom edge), so slots can be exchanged without moving the figure.
 *
 * Fallback chain: the emotion's slot -> `neutral` -> the original flat chibi (`resolveFrame` returns null; the vector mouth is only
 * ever drawn on that original chibi, behind ?mouth=vector).
 */
export const SLOT_NAMES: readonly Expr[] = ['neutral', 'happy', 'laugh', 'surprised', 'sad', 'angry', 'shy', 'thinking'];
export const isSlot = (x: unknown): x is Expr => typeof x === 'string' && (SLOT_NAMES as readonly string[]).includes(x);
/** short names for the picker (tooltips / labels) */
export const SLOT_JA: Record<Expr, string> = { neutral: 'ふつう', happy: 'うれしい', laugh: 'わらい', surprised: 'おどろき', sad: 'かなしい', angry: 'おこり', shy: 'はずかし', thinking: 'うーん' };

export type EmotionSlots = Partial<Record<Expr, string>>;
export type StickerSet = { id: string; slots: EmotionSlots };

/** the slot's picture, else neutral's, else null (= show the original chibi) */
export const resolveFrame = (slots: EmotionSlots | null | undefined, expr: Expr): string | null => slots?.[expr] ?? slots?.neutral ?? null;
/** every picture of the set, once (to preload them: a swap must never wait for the network) */
export const stickerUrls = (slots: EmotionSlots | null | undefined): string[] => [...new Set(Object.values(slots ?? {}).filter((u): u is string => !!u))];
/** the slots a speaker has really filled */
export const filledSlots = (slots: EmotionSlots | null | undefined): Expr[] => SLOT_NAMES.filter((e) => !!slots?.[e]);
/** a set is usable only with a neutral slot (every other slot falls back to it) */
export const usable = (s: StickerSet | null | undefined): s is StickerSet => !!s?.slots.neutral;
