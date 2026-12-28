// Chat stage: the stickers of the picker row = the old chat's lab pack of e01 (talk / happy-talk / surprised-talk + the two user-style samples) plus the two other motion stickers that exist in
// the repo (bounce-burst, spin-pop): the 2D thumbnails are the old art, unchanged. What each does in 3D is lib/chatstage/sticker3d.
import { labPack, slotOfManifest } from '@/lib/moonchat/labPack';
import type { StickerSlot } from '@/lib/moonchat/stickers';
import bounce from '../../public/lab/motion-stickers/defaults/bounce-burst.json';
import spin from '../../public/lab/motion-stickers/defaults/spin-pop.json';

/** plain, short names for the picker (2-5 characters; the old chat's long names 'うれしく話す', 'ばんざい（見本）' do not fit under a 44 px icon). Also the emotion slots, for any picker that lists them. */
export const STICKER_NAME: Record<string, string> = {
  talk: 'ふつう', neutral: 'ふつう', 'happy-talk': 'うれしい', happy: 'うれしい', 'surprised-talk': 'おどろき', surprised: 'おどろき', banzai: 'ばんざい', jump: 'とびあがり', 'bounce-burst': 'はじける', 'spin-pop': 'くるりん',
  laugh: 'わらい', sad: 'かなしい', angry: 'おこる', shy: 'はずかしい', thinking: 'うーん',
};
export const stickerName = (id: string, fallback?: string): string => STICKER_NAME[id] ?? fallback ?? id;

type Manifest = Parameters<typeof slotOfManifest>[0];
let cache: StickerSlot[] | null = null;
export function stageStickers(): StickerSlot[] {
  if (cache) return cache;
  const base = labPack('e01')?.slots ?? [];
  const extra = [slotOfManifest(bounce as Manifest, 'bounce-burst', base.length, undefined, { name: 'はじける' }), slotOfManifest(spin as Manifest, 'spin-pop', base.length + 1, undefined, { name: 'くるりん' })];
  cache = [...base, ...extra].map((s, i) => ({ ...s, order: i, name: stickerName(s.id, s.name) }));
  return cache;
}
