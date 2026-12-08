/**
 * Client 2026-12-08 (R59 on the iPad: 「四角く切り取られた画像が置かれている感じ」): where a work sits IN a room picture,
 * measured on the painted room (fractions of its 9:16 picture: x0, y0, x1, y1), so it reads as part of the scene —
 * Pluto: the open book's two pages (the cover printed on the right page, the title on the left); Uranus: the floor of
 * the stage / glass case the goods stand on (the bottom edge is where they stand). The other rooms' displays are the
 * painted screens / frames already measured in planetRoomsRig.json.
 */
export type RoomRect = readonly [number, number, number, number];

/** Pluto's six library rooms: [left page, right page] (the flat part of each page, inside its curve) */
export const PLUTO_PAGES: Record<string, readonly [RoomRect, RoomRect]> = {
  a: [
    [0.38, 0.332, 0.494, 0.394],
    [0.512, 0.332, 0.624, 0.394],
  ],
  b: [
    [0.29, 0.18, 0.485, 0.285],
    [0.515, 0.185, 0.72, 0.285],
  ],
  c: [
    [0.35, 0.212, 0.507, 0.315],
    [0.532, 0.207, 0.73, 0.315],
  ],
  d: [
    [0.41, 0.338, 0.56, 0.414],
    [0.586, 0.336, 0.735, 0.416],
  ],
  e: [
    [0.28, 0.388, 0.488, 0.49],
    [0.512, 0.385, 0.728, 0.49],
  ],
  f: [
    [0.315, 0.284, 0.498, 0.378],
    [0.518, 0.282, 0.715, 0.378],
  ],
};

/** Uranus: where the goods stand — the carousel stage's pedestal (a) and the glass case's floor (b); the others are lit windows (their rig area) */
export const URANUS_STANDS: Record<string, RoomRect> = {
  a: [0.4, 0.455, 0.62, 0.59],
  b: [0.37, 0.29, 0.67, 0.418],
};

/** the room type of a room id ('a-sky' → 'a') */
export const roomType = (room: string) => room.split('-')[0];

/** a measured rect of the picture on the screen (px), given the picture's box */
export function rectOnScreen(r: RoomRect, box: { left: number; top: number; width: number; height: number }) {
  const [x0, y0, x1, y1] = r;
  return { left: box.left + x0 * box.width, top: box.top + y0 * box.height, width: (x1 - x0) * box.width, height: (y1 - y0) * box.height };
}
