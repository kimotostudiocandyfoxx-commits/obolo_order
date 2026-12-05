import { SHIP_SCENES } from "@obolo/shared";
import { SHIP_DIR } from "./ship";

/**
 * Client 2026-12-05 (way (b), decided): a person's Mercury island page (〔マイアイランド〕/〔〇〇のアイランド〕). The
 * background is the island painted once for their player ship (design/cast/island, scripts/planet-home/island-queue.py):
 * the island in the centre-back with an open middle — the big spinning record of the song being played rises there —
 * a small dock where their mini boat is moored (it bobs and drifts a little along the dock), and a curved pier in front
 * where their songs stand as round records, swiped left/right. Nothing is painted per member (their boat is their home
 * mini), so the page costs nothing.
 */

/** where things sit on an island picture, as fractions of its 9:16 box */
export interface IslandLayout {
  /** the big record: centre x, centre y, diameter (of the box width) */
  disc: readonly [number, number, number];
  /** the boat's moored spot: centre x, waterline y, width (of the box width) */
  dock: readonly [number, number, number];
  /** the pier band the records stand on: the middle record's centre y, how much the ends rise */
  pier: readonly [number, number];
}

export const ISLAND_DEFAULT: IslandLayout = { disc: [0.5, 0.42, 0.44], dock: [0.76, 0.63, 0.3], pier: [0.79, 0.035] };

/** measured per painted island (where a picture differs from the default) */
export const ISLAND_LAYOUTS: Readonly<Record<string, Partial<IslandLayout>>> = {};

export const islandPicture = (ship: string) => `${SHIP_DIR}/island/island-${SHIP_SCENES[ship] ? ship : "11"}.webp`;
export const islandLayoutOf = (ship: string): IslandLayout => ({ ...ISLAND_DEFAULT, ...(ISLAND_LAYOUTS[ship] ?? {}) });

/** the 9:16 box the island is drawn in: covering a portrait screen; in landscape the full height, centred */
export function islandBox(w: number, h: number): { left: number; top: number; width: number; height: number } {
  if (w > h) {
    const width = h * (9 / 16);
    return { left: (w - width) / 2, top: 0, width, height: h };
  }
  const width = Math.max(w, h * (9 / 16));
  const height = width * (16 / 9);
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}

/** how far apart neighbouring records stand (of the box width) */
export const RECORD_STEP = 0.2;
/** a record's diameter in the middle (of the box width) */
export const RECORD_SIZE = 0.21;

/**
 * a record on the pier, `d` places from the one in front (d may be fractional while dragging): centre x / y as fractions
 * of the box, its scale and opacity — the pier curves, so records further out stand a little higher, smaller and fainter
 */
export function recordAt(d: number, pier: IslandLayout["pier"] = ISLAND_DEFAULT.pier): { x: number; y: number; scale: number; opacity: number } {
  const a = Math.abs(d);
  return {
    x: 0.5 + d * RECORD_STEP,
    y: pier[0] - pier[1] * Math.min(a, 3) ** 1.4,
    scale: Math.max(0.55, 1 - a * 0.13),
    opacity: a <= 2.2 ? 1 : a >= 3 ? 0 : 1 - (a - 2.2) / 0.8,
  };
}

/** the record in front after a drag of `dx` (fractions of the box width) from `focus`, kept within the songs */
export function focusAfterDrag(focus: number, dx: number, n: number): number {
  if (n <= 0) return 0;
  return Math.min(n - 1, Math.max(0, Math.round(focus - dx / RECORD_STEP)));
}

/** a swipe that closes the page: mostly downward and long enough */
export const isSwipeDown = (dx: number, dy: number, h: number) => dy > Math.max(80, h * 0.12) && dy > Math.abs(dx) * 1.5;
