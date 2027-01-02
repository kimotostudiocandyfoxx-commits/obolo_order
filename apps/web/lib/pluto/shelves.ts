/**
 * Where the works stand in the painted rooms (public/pluto/room1.webp = plutoR1, room2.webp = plutoR2, both 1536 x 1024): MEASURED shelf lines (each board's feet line, with the perspective slope) and the painted things to keep clear of
 * (plants, stool, lantern, picture frame). Works stand in groups of 3 to 6 between the painted books, feet on the board, a slight lean, widths / heights varied; a room shows one page of them (`pageSize`), the same shelves refill when you drag on.
 * Pure, no drawing: the numbers are tested.
 */
export type ShelfKind = 'my' | 'oshi';
export type Slot = { x: number; y: number; w: number; h: number; rot: number; sprite: number };
type Line = { x0: number; y0: number; x1: number; y1: number };
type Rect = [number, number, number, number];
const ROOMS: Record<ShelfKind, { lines: Line[]; skip: Rect[] }> = {
  my: {
    lines: [...[279, 347, 423, 500, 576, 655, 725].map((y) => ({ x0: 622, y0: y, x1: 858, y1: y })), ...[272, 347, 424, 501, 577].map((y) => ({ x0: 915, y0: y, x1: 1002, y1: y }))],
    skip: [[640, 195, 708, 485], [795, 375, 870, 428], [820, 430, 890, 575], [830, 612, 872, 665], [915, 430, 985, 500], [900, 520, 980, 578]],
  },
  oshi: {
    lines: [{ x0: 1205, y0: 288, x1: 1445, y1: 258 }, { x0: 1205, y0: 394, x1: 1445, y1: 354 }, { x0: 1205, y0: 508, x1: 1445, y1: 462 }, { x0: 970, y0: 326, x1: 1112, y1: 313 }, { x0: 970, y0: 442, x1: 1112, y1: 429 }],
    skip: [[1320, 310, 1395, 400], [1395, 330, 1470, 400], [1190, 500, 1285, 600], [1335, 560, 1500, 700], [1035, 338, 1092, 410], [1085, 255, 1125, 305]],
  },
};
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** number of sprite cells in the room's atlas (public/pluto/spines1.webp has 8, spines2.webp 4; the oshi room uses both = 12) */
export const SPRITE_COUNT: Record<ShelfKind, number> = { my: 8, oshi: 12 };
export function shelfSlots(kind: ShelfKind): Slot[] {
  const { lines, skip } = ROOMS[kind], r = mul(kind === 'my' ? 11 : 29), out: Slot[] = [];
  for (const L of lines) {
    const slope = (L.y1 - L.y0) / (L.x1 - L.x0), ang = Math.atan(slope); let x = L.x0 + 4 + r() * 10;
    while (x < L.x1 - 14) {
      const n = 3 + Math.floor(r() * 4);
      for (let i = 0; i < n && x < L.x1 - 14; i++) {
        const w = 13 + Math.floor(r() * 7), h = 50 + Math.floor(r() * 13), cx = x + w / 2, y = L.y0 + (cx - L.x0) * slope;
        if (!skip.some(([a, b, c, d]) => cx + w / 2 > a && cx - w / 2 < c && y > b && y - h < d)) out.push({ x: cx, y, w, h, rot: (ang * 180) / Math.PI + (r() - 0.5) * 3, sprite: Math.floor(r() * SPRITE_COUNT[kind]) });
        x += w + 1;
      }
      x += 38 + r() * 70;
    }
  }
  return out;
}
/** pages: the same shelves refill with the next works when you drag on */
export const pageCount = (works: number, kind: ShelfKind, slots = shelfSlots(kind).length): number => Math.max(1, Math.ceil(works / Math.max(1, slots)));
