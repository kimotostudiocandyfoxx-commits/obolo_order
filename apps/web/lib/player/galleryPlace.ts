import type { HomeWork } from '@obolo/shared';
import { castOfWork, castPicture } from '../planetTemplate/castWorks';
import type { RoomArea } from './planetRooms';

/**
 * Client 2026-12-06 (step 3: Jupiter and Uranus as good as Mars): the maker's atelier (木星) and shop (天王星) — their
 * numbers, kept here so they are tested. The display (the gold frame / the glass case) as big as the screen allows on
 * any phone shape, upright and sideways, and — upright — standing where the maker's room picture has its own empty frame
 * or case (planetRoomsRig.json), so the work sits in the room, only larger.
 */

export type GalleryPlanet = 'jupiter' | 'uranus';
export type Rect = { x: number; y: number; w: number; h: number };
export type Box = { left: number; top: number; width: number; height: number };
export type GalleryLayout = { orient: 'portrait' | 'landscape'; stand: Rect; panel: Rect; bg: Box };

/** the top bar (← もどる and the name) and its gap */
const BAR = 64;
/** the display's shape: the atelier's frame a little taller than wide, the shop's case square */
export const DISPLAY_ASPECT: Record<GalleryPlanet, number> = { jupiter: 0.8, uranus: 1 };

/**
 * The display and the panel. Upright: the room picture covers the screen (9:16), moved sideways so its own frame is
 * in the middle; the display is centred on that frame's height when it fits (else in the room left between the top bar
 * and the panel), the maker / title / 〔大きく見る〕 under it and the shelf at the bottom. Sideways: the display stands
 * on the left and the panel beside it. `row`: the height the shelf needs (0: one work); `k`: the large-screen scale.
 */
export function galleryLayout(planet: GalleryPlanet, w: number, h: number, row: number, k = 1, area: RoomArea | null = null): GalleryLayout {
  const aspect = DISPLAY_ASPECT[planet];
  const portrait = w <= h * 1.1;
  if (portrait) {
    const width = Math.max(w, h * (9 / 16));
    const height = width * (16 / 9);
    const left = area ? Math.min(0, Math.max(w - width, w / 2 - area[0] * width)) : (w - width) / 2;
    const top = (h - height) / 2;
    const pill = Math.round((planet === 'uranus' ? 136 : 112) * k); // the maker, the title (the price), 〔大きく見る〕
    const room = h - BAR - pill - row - 28; // (the frame's gold ring stands out ~20 px round the display)
    const dh = Math.max(150, Math.min(room, (w - 48) / aspect, 560));
    const dw = dh * aspect;
    const free = BAR + Math.max(6, (room - dh) / 2);
    const want = area ? top + area[1] * height - dh / 2 : free;
    const y = Math.min(Math.max(BAR + 6, want), BAR + room - dh + 4);
    return { orient: 'portrait', stand: { x: (w - dw) / 2, y, w: dw, h: dh }, panel: { x: 16, y: y + dh + 24, w: w - 32, h: Math.max(pill, h - (y + dh + 24) - row) }, bg: { left, top, width, height } };
  }
  // (the gold ring / the case's glow stand ~20 px out: kept clear of the top bar and the edges)
  // audit M12: a big screen lets the display grow with the stage's scale (560 px on a phone sideways, ~1000 on 1440p)
  const dh = Math.max(120, Math.min(h - BAR - 40, (w * 0.44) / aspect, 560 * k));
  const dw = dh * aspect;
  const x = Math.max(28, w * 0.06);
  const y = Math.max(BAR + 14, (h - dh) / 2 + 12);
  const px = x + dw + Math.max(20, w * 0.04);
  const height = w * (16 / 9);
  const top = area ? Math.min(0, Math.max(h - height, h / 2 - area[1] * height)) : (h - height) / 2;
  return { orient: 'landscape', stand: { x, y, w: dw, h: dh }, panel: { x: px, y: BAR - 10, w: Math.max(160, w - px - 24), h: h - BAR - 6 }, bg: { left: 0, top, width: w, height } };
}

/** what a work shows: an atelier's art, a shop's goods picture (a resident's own painted one) */
export function galleryPic(planet: GalleryPlanet, w: HomeWork): string | null {
  if (planet === 'uranus') {
    const cast = castOfWork(w)?.cast;
    if (cast) return castPicture(cast, 'uranus');
    return w.thumbUrl ?? w.url ?? null;
  }
  return w.url || w.thumbUrl || null;
}

/** a resident's goods are their own painted picture (no mock-up round it); a member's sit on their goods' mock-up */
export const isCastGoods = (w: HomeWork) => !!castOfWork(w)?.cast;
/**
 * audit H4: a resident's Jupiter art already has a frame painted round it — ours is left off (no frame inside a frame);
 * a member's art gets our gold frame
 */
export const hasPaintedFrame = (planet: GalleryPlanet, w: HomeWork) => planet === 'jupiter' && !!castOfWork(w)?.cast;

/** ▶ (the whole home, one work after another): how long each stays before the next comes by itself */
export const SHOW_HOLD_MS: Record<GalleryPlanet, number> = { jupiter: 5200, uranus: 4200 };

/** the next place in a list (browsing: null past either end) */
export function step(n: number, len: number, d: 1 | -1): number | null {
  const m = n + d;
  return m < 0 || m >= len ? null : m;
}

/**
 * A fullscreen item fitted into the screen with a margin (contain): the art's own shape when known (a square until
 * then), never under the top bar or past the bottom caption.
 */
export function showBox(w: number, h: number, ratio = 1, caption = 96): { w: number; h: number } {
  const mw = w - 32;
  const mh = Math.max(120, h - 72 - caption);
  const k = Math.min(mw / ratio, mh);
  return { w: Math.round(k * ratio), h: Math.round(k) };
}
