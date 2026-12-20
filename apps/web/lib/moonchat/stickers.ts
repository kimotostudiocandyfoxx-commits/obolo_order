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

/* ───────────────────────── packs: more than 8 stickers, motion variants later ───────────────────────── */

/**
 * A user's stickers as a PACK: an ordered list of slots with ids (the 8 built-in emotions use their emotion name as id; anything else
 * is an id the user's pack defines, e.g. made later, or bought as an extra). A message carries the sticker's ID in `meta.slot`; a receiver
 * that lacks it falls back: id -> a sticker of the same emotion -> neutral -> the original chibi. A slot may also hold a MOTION variant
 * (a short transparent video or a frame strip): `motion` is optional and nothing plays it yet (no creation or purchase UI in this stage).
 */
export type StickerMedia = { kind: 'still' | 'motion'; url: string; /** motion as a frame strip: frame count */ frames?: number; durationMs?: number };
/** a motion sticker's sprite sheet (WebP, alpha; design/spec/moon-core/MOTION-STICKERS.md, lib/motionsticker/spec.ts): a grid of equal cells played on a canvas */
export type MotionSheet = { url: string; frames: number; cols: number; cellW: number; cellH: number; durationMs: number; loop: boolean; /** the poster's frame index (default 0; `still` is that frame as a picture) */ poster?: number };
export type StickerSlot = {
  id: string;
  /** position in the selector (ascending) */
  order: number;
  name?: string;
  /** which feeling this answers: the auto choice, the fallback and the motion rules use it (the 8 built-ins: their own name) */
  emotion?: Expr;
  /** 'still' (default) or 'motion': a motion slot still has its `still` (frame 0: shown while loading, when effects are reduced, and as the thumbnail) */
  kind?: 'still' | 'motion';
  /** the closed-mouth picture (512x768 canvas) */
  still: StickerMedia & { kind: 'still' };
  /** kind 'motion': the sprite sheet */
  motion?: MotionSheet;
  /** LAB EXPERIMENT (?flap=raw|head): open-mouth pictures of the same emotion; absent = closed only */
  openMouth?: { raw?: string; head?: string };
};
export type StickerPack = { id: string; ownerId?: string; name?: string; slots: StickerSlot[] };
export const MAX_PACK = 60;
export const STICKER_ID = /^[A-Za-z0-9_-]{1,24}$/;
export const isStickerId = (x: unknown): x is string => typeof x === 'string' && STICKER_ID.test(x);

export const orderedSlots = (p: StickerPack | null | undefined): StickerSlot[] => [...(p?.slots ?? [])].sort((a, b) => a.order - b.order).slice(0, MAX_PACK);
/** the feeling of a sticker id (a built-in's own name; else the slot's `emotion`; else neutral) */
export const emotionOfId = (p: StickerPack | null | undefined, id: string): Expr => (isSlot(id) ? id : p?.slots.find((s) => s.id === id)?.emotion ?? 'neutral');
/** when a feeling has no sticker of its own, the nearest one (laugh -> happy; sad / angry / shy / thinking -> neutral) */
const NEAR: Record<Expr, Expr[]> = { neutral: [], happy: ['laugh'], laugh: ['happy'], surprised: [], sad: ['neutral'], angry: ['neutral'], shy: ['neutral'], thinking: ['neutral'] };
const emoOfSlot = (s: StickerSlot): Expr | undefined => s.emotion ?? (isSlot(s.id) ? s.id : undefined);
/**
 * The sticker to show for an id: the id itself -> a sticker of the same feeling (`hint` when the id is unknown: the line's own feeling) ->
 * the nearest feeling -> the neutral one -> the first of the pack -> null (= the flat chibi). So a pack of THREE still answers every message.
 */
export function resolveSticker(p: StickerPack | null | undefined, id: string, hint?: Expr): StickerSlot | null {
  if (!p?.slots.length) return null;
  const slots = orderedSlots(p);
  const exact = slots.find((s) => s.id === id);
  if (exact) return exact;
  const emo = id === 'neutral' ? 'neutral' : p.slots.find((s) => s.id === id)?.emotion ?? (isSlot(id) ? id : hint ?? 'neutral');
  for (const e of [emo, ...NEAR[emo], 'neutral' as Expr]) {
    const m = slots.find((s) => emoOfSlot(s) === e);
    if (m) return m;
  }
  return slots[0];
}
/** the sticker id the mood rules pick for a feeling out of THIS pack (the text-based 自動 choice) */
export const autoStickerId = (p: StickerPack | null | undefined, emotion: Expr): string => resolveSticker(p, emotion)?.id ?? 'neutral';
export const packUrls = (p: StickerPack | null | undefined, withOpen = false): string[] => [...new Set(orderedSlots(p).flatMap((s) => [s.still.url, ...(withOpen ? [s.openMouth?.raw, s.openMouth?.head].filter((u): u is string => !!u) : [])]))];
export const usablePack = (p: StickerPack | null | undefined): p is StickerPack => !!p && p.slots.length > 0;

/** the 8-slot lab set as a pack (ids = emotion names, in the slot order) */
export function packOfSet(set: StickerSet): StickerPack {
  return { id: set.id, slots: SLOT_NAMES.filter((e) => !!set.slots[e]).map((e, i) => ({ id: e, order: i, name: SLOT_JA[e], emotion: e, still: { kind: 'still' as const, url: set.slots[e] as string } })) };
}
/** LAB ONLY: a bigger pack (`n` stickers, up to 60) made by repeating the 8 pictures under new ids, to try the selector at 20-30 */
export function bigPack(base: StickerPack, n: number): StickerPack {
  const b = orderedSlots(base);
  if (!b.length) return base;
  const slots: StickerSlot[] = [...b];
  for (let i = b.length; i < Math.min(MAX_PACK, n); i++) {
    const s = b[i % b.length];
    slots.push({ id: `x${String(i).padStart(2, '0')}`, order: i, name: `${s.name ?? s.id}${Math.floor(i / b.length) + 1}`, emotion: s.emotion, still: s.still });
  }
  return { ...base, id: `${base.id}-${slots.length}`, slots };
}
