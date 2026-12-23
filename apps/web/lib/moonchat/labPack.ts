import type { MotionStickerSlot } from '@/lib/motionsticker/spec';
import { posterFrame } from '@/lib/motionsticker/spec';
import type { Expr } from './adapter';
import { maskUrlFor } from '@/lib/memberColor/robeRecolour';
import type { StickerPack, StickerSlot } from './stickers';
import e01Talk from '../../public/lab/motion-stickers/defaults/e01-talk.json';
import e01Happy from '../../public/lab/motion-stickers/defaults/e01-happy-talk.json';
import e01Surprised from '../../public/lab/motion-stickers/defaults/e01-surprised-talk.json';
import e03Talk from '../../public/lab/motion-stickers/defaults/e03-talk.json';
import e03Happy from '../../public/lab/motion-stickers/defaults/e03-happy-talk.json';
import e03Surprised from '../../public/lab/motion-stickers/defaults/e03-surprised-talk.json';
import banzai from '../../public/lab/motion-stickers/defaults/banzai.json';
import jump from '../../public/lab/motion-stickers/defaults/surprise-jump.json';

/**
 * LAB ONLY: the sticker pack of a lab friend. Owner 12/20: NO still-only stickers; the default pack is THREE calm conversational motion stickers that
 * LOOP while the person speaks; the poster (first frame) is shown otherwise. The 4th onward is user-made.
 *   talk            ふつうに話す   (neutral; also sad / angry / shy / thinking)
 *   happy-talk      うれしく話す   (happy, laugh)
 *   surprised-talk  おどろいて話す (surprised)
 * e01 and e03: the real klein-made sets (public/lab/motion-stickers/defaults/<id>-<name>.json, by the sticker agent; the manifests are read directly).
 * e07: TEMPORARY free code presets (scripts/make-motion-presets.py). The other nine friends have no pack: the flat chibi poster with the code motion.
 * e01 also has two OPTIONAL extra stickers (4th and 5th), labelled as user-style samples: ばんざい and びっくり飛び上がり (poster = a clean standing frame).
 * `emotion` is what the text-based 自動 choice and the fallback use; the samples have none (they are never picked automatically).
 */
const MINE = '/lab/moonchat/motion/';
type Manifest = { url: string; still: string; frames: number; cols: number; cellW: number; cellH: number; durationMs: number; loop: boolean; title?: string; poster?: number };
/** a manifest of the sticker agent -> a pack slot (the poster is the manifest's `still`) */
export function slotOfManifest(m: Manifest, id: string, order: number, emotion: Expr | undefined, o: { name?: string; still?: string } = {}): StickerSlot {
  const motion: Omit<MotionStickerSlot, 'kind' | 'still'> = { url: m.url, frames: m.frames, cols: m.cols, cellW: m.cellW, cellH: m.cellH, durationMs: m.durationMs, loop: true, ...(m.poster ? { poster: posterFrame(m) } : {}) };
  return { id, order, name: o.name ?? m.title ?? id, ...(emotion ? { emotion } : {}), kind: 'motion', still: { kind: 'still', url: o.still ?? m.still }, motion };
}
const sheet = (url: string) => ({ url, frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: true });
const preset = (id: string, order: number, name: string, emotion: Expr, fid: string, p: string): StickerSlot => ({ id, order, name, emotion, kind: 'motion', still: { kind: 'still', url: `${MINE}${fid}-${p}.still.webp` }, motion: sheet(`${MINE}${fid}-${p}.sheet.webp`) });

export const DEFAULT_IDS = ['talk', 'happy-talk', 'surprised-talk'] as const;
export const SAMPLE_IDS = ['banzai', 'jump'] as const;

export function labPack(id: string): StickerPack | null {
  if (id === 'e01') {
    return { id: 'lab-e01-motion', slots: [
      slotOfManifest(e01Talk as Manifest, 'talk', 0, 'neutral'),
      slotOfManifest(e01Happy as Manifest, 'happy-talk', 1, 'happy'),
      slotOfManifest(e01Surprised as Manifest, 'surprised-talk', 2, 'surprised'),
      slotOfManifest({ ...(banzai as Manifest), poster: 23 }, 'banzai', 3, undefined, { name: 'ばんざい（見本）', still: `${MINE}banzai.poster.webp` }),
      slotOfManifest({ ...(jump as Manifest), poster: 23 }, 'jump', 4, undefined, { name: 'びっくり飛び上がり（見本）', still: `${MINE}surprise-jump.poster.webp` }),
    ] };
  }
  if (id === 'e03') {
    return { id: 'lab-e03-motion', slots: [
      slotOfManifest(e03Talk as Manifest, 'talk', 0, 'neutral'),
      slotOfManifest(e03Happy as Manifest, 'happy-talk', 1, 'happy'),
      slotOfManifest(e03Surprised as Manifest, 'surprised-talk', 2, 'surprised'),
    ] };
  }
  if (id === 'e07') {
    return { id: 'lab-e07-motion', slots: [
      preset('talk', 0, 'ふつうに話す', 'neutral', 'e07', 'talk'),
      preset('happy-talk', 1, 'うれしく話す', 'happy', 'e07', 'cheer'),
      preset('surprised-talk', 2, 'おどろいて話す', 'surprised', 'e07', 'jump'),
    ] };
  }
  return null;
}

/**
 * The pack for a member whose SAVED look dresses the figure (core mode): only the stickers whose pictures have robe masks (maskUrlFor: today e01's three), so the robe can be recoloured in the member colour.
 * A sticker without masks would draw the art's own RED robe (e03 / e07 stand-ins: found by the look tour); with no maskable sticker left the flat chibi (always recoloured) is used instead.
 */
export function maskedPackOnly(pack: StickerPack | null): StickerPack | null {
  if (!pack) return null;
  const slots = pack.slots.filter((sl) => !!maskUrlFor(sl.still.url) && (sl.kind !== 'motion' || !!maskUrlFor((sl as { motion?: { url: string } }).motion?.url ?? '')));
  return slots.length ? { ...pack, id: `${pack.id}-masked`, slots } : null;
}
/** labPack for the core: a figure the member colour can paint (see maskedPackOnly) */
const LOOK_PACKS = new Map<string, StickerPack | null>();
export const lookPack = (id: string): StickerPack | null => { if (!LOOK_PACKS.has(id)) LOOK_PACKS.set(id, maskedPackOnly(labPack(id))); return LOOK_PACKS.get(id) ?? null; };
