// Chat stage: the stickers of the picker row = the old chat's lab pack of e01 (talk / happy-talk / surprised-talk + the two user-style samples) plus the two other motion stickers that exist in
// the repo (bounce-burst, spin-pop): the 2D thumbnails are the old art, unchanged. What each does in 3D is lib/chatstage/sticker3d.
import { labPack, slotOfManifest } from '@/lib/moonchat/labPack';
import type { StickerSlot } from '@/lib/moonchat/stickers';
import bounce from '../../public/lab/motion-stickers/defaults/bounce-burst.json';
import spin from '../../public/lab/motion-stickers/defaults/spin-pop.json';

type Manifest = Parameters<typeof slotOfManifest>[0];
let cache: StickerSlot[] | null = null;
export function stageStickers(): StickerSlot[] {
  if (cache) return cache;
  const base = labPack('e01')?.slots ?? [];
  const extra = [slotOfManifest(bounce as Manifest, 'bounce-burst', base.length, undefined, { name: 'はじける' }), slotOfManifest(spin as Manifest, 'spin-pop', base.length + 1, undefined, { name: 'くるりん' })];
  cache = [...base, ...extra].map((s, i) => ({ ...s, order: i, name: s.id === 'talk' ? 'ふつう' : s.id === 'happy-talk' ? 'うれしく' : s.id === 'surprised-talk' ? 'おどろいて' : s.id === 'banzai' ? 'ばんざい' : s.id === 'jump' ? 'とびあがり' : s.name }));
  return cache;
}
