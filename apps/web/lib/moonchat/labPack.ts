import type { StickerPack, StickerSlot } from './stickers';

/**
 * LAB ONLY: the default sticker pack of a lab friend (owner 12/20: NO still-only stickers; the default pack is THREE motion stickers that loop
 * while the person speaks; the poster = the first frame is shown otherwise):
 *   talk   ふつうに話す   (neutral)   the calm talking idle
 *   banzai ばんざい       (happy)     cheer
 *   jump   びっくり飛び上がり (surprised) surprise jump
 * e01: banzai + jump are the klein-made defaults (public/lab/motion-stickers/defaults, made by the sticker agent; they will be replaced by improved
 * versions); `talk` is a TEMPORARY code preset on e01's neutral sticker (scripts/make-motion-presets.py). e03 and e07: all three are TEMPORARY code
 * presets on their own stickers. Friends without a pack (the other nine) fall back to the flat chibi poster with the code motion.
 */
const DEF = '/lab/motion-stickers/defaults/';
const MINE = '/lab/moonchat/motion/';
const sheet = (url: string) => ({ url, frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: true });
const slot = (id: string, order: number, name: string, emotion: StickerSlot['emotion'], still: string, url: string): StickerSlot => ({ id, order, name, emotion, kind: 'motion', still: { kind: 'still', url: still }, motion: sheet(url) });

export const DEFAULT_TITLES = { talk: 'ふつうに話す', banzai: 'ばんざい', jump: 'びっくり飛び上がり' } as const;

export function labPack(id: string): StickerPack | null {
  if (id === 'e01') {
    return { id: 'lab-e01-motion', slots: [
      slot('talk', 0, DEFAULT_TITLES.talk, 'neutral', `${MINE}e01-talk.still.webp`, `${MINE}e01-talk.sheet.webp`),
      slot('banzai', 1, DEFAULT_TITLES.banzai, 'happy', `${DEF}banzai.still.webp`, `${DEF}banzai.sheet.webp`),
      slot('jump', 2, DEFAULT_TITLES.jump, 'surprised', `${DEF}surprise-jump.still.webp`, `${DEF}surprise-jump.sheet.webp`),
    ] };
  }
  if (id === 'e03' || id === 'e07') {
    return { id: `lab-${id}-motion`, slots: [
      slot('talk', 0, DEFAULT_TITLES.talk, 'neutral', `${MINE}${id}-talk.still.webp`, `${MINE}${id}-talk.sheet.webp`),
      slot('banzai', 1, DEFAULT_TITLES.banzai, 'happy', `${MINE}${id}-cheer.still.webp`, `${MINE}${id}-cheer.sheet.webp`),
      slot('jump', 2, DEFAULT_TITLES.jump, 'surprised', `${MINE}${id}-jump.still.webp`, `${MINE}${id}-jump.sheet.webp`),
    ] };
  }
  return null;
}
