// avatarThumb(spec, px): the ONE 2D picture of an avatar (CONSISTENCY-PLAN §3.2 T1). It is baked ON THE DEVICE from the same 3D avatar every other screen shows (one loader, lib/avatar/load.ts):
// idle pose, closed mouth, transparent background; cached in memory (LRU) + the Cache API; the key holds animal, colour, look, robe, kazari, pose, size and framing, so any change shows a NEW picture, never a stale one.
// Lists, notifications, chat message rows etc. draw the bitmap (1 draw each); only speakers / the plaza heroes are live 3D. Needs WebGL: in a non-GL environment the promise rejects and the caller shows `avatarThumbFallback`.
// The old painted-art 2D renderer (lib/profile/defaultFigureClient + region maps) is the LEGACY FALLBACK only, see lib/profile/defaultFigureClient.ts (header marks it LEGACY).
import { SnapshotCache } from '@/lib/chat3d/snapshotCache';
import { SharedRenderer } from '@/lib/chat3d/sharedRenderer';
import { loadAvatar } from '@/lib/chat3d/avatar';
import { BakeQueue } from './thumbQueue';
import { thumbKey, type ThumbFraming } from './thumbKey';
import type { AvatarSpec } from './spec';

export type { ThumbFraming };
export const THUMB_MAX_PX = 512;
let cache: SnapshotCache | null = null; let gl: SharedRenderer | null = null; const queue = new BakeQueue<ImageBitmap>();
export const thumbCache = () => (cache ??= new SnapshotCache());
const renderer = () => (gl ??= new SharedRenderer(THUMB_MAX_PX, THUMB_MAX_PX));

/** the device-baked thumbnail of an avatar: ImageBitmap px x px (square), transparent. `framing`: 'full' (whole figure, default), 'bust', 'head'. */
export function avatarThumb(spec: AvatarSpec, px = 96, o: { framing?: ThumbFraming } = {}): Promise<ImageBitmap> {
  const size = Math.max(16, Math.min(THUMB_MAX_PX, Math.round(px))); const framing = o.framing ?? 'full'; const key = thumbKey(spec, size, framing);
  return thumbCache().get(key).then((hit) => hit ?? queue.run(key, async () => {
    const again = await thumbCache().get(key); if (again) return again; // baked by an earlier job while this one waited
    const av = await loadAvatar({ kind: spec.animal, color: spec.colour, look: spec.look, robe: spec.robe ?? null }, { mouth: false });
    try { av.freeze('closed'); return await thumbCache().put(key, renderer().snapshot(av, framing, size)); } finally { av.dispose(); }
  }));
}
/** how many thumbnails are waiting to bake (the caller shows a quiet member-colour silhouette until its promise resolves) */
export const avatarThumbPending = () => queue.pending;
