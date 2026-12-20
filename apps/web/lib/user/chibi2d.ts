/**
 * The per-user 2D chibi (≈4.3 heads, full body, transparent cut-out; design/spec/chibi2d.md, owner 2026-12-20).
 * MATERIAL ONLY: no shipped screen imports this yet (CHIBI2D_ENABLED stays false until the owner wires it in, e.g. the
 * lower-left friend of the plaza tap card). It only resolves which picture to show and falls back to the 3D head's own
 * render (the `cards` strip of the head3d record: 8 turned views of the 3D figure, the FRONT one is used).
 */

/** off by default: nothing in production reads the 2D chibi until the owner switches it on */
export const CHIBI2D_ENABLED = false;

/** the asset sizes (design/spec/chibi2d.md §1) */
export const CHIBI2D_SIZE = { full: [512, 768], thumb: [256, 384] } as const;
/** the 3D render strip the fallback reads: 8 frames of 128x160 side by side, frame 0 = front */
export const CARDS_FRAME = { w: 128, h: 160, n: 8 } as const;

/** the parts of a member's head3d record this needs (look.head3d; the 2D chibi lives in the same per-version folder) */
export type Chibi2dRecord = {
  status?: string;
  /** head3d/<shard>/<user>/<v>/chibi2d.webp and chibi2d-t.webp (512x768 / 256x384, webp with alpha) */
  chibi2d?: { url: string; thumb?: string } | null;
  /** head3d/<shard>/<user>/<v>/cards.webp (the 3D figure's 8-view strip) */
  cards?: string | null;
};

export type Chibi2dPick =
  | { kind: 'chibi2d'; url: string; w: number; h: number }
  | { kind: 'cards'; url: string; frame: { x: number; y: number; w: number; h: number }; sheet: { w: number; h: number } }
  | { kind: 'none' };

/**
 * Which picture to show for a member at a given display height (CSS px): the 2D chibi (the thumb below 200 px on screen,
 * the full one above, so a small card never downloads 512x768), else the 3D render's front frame, else nothing (the caller
 * keeps its own placeholder). `force` lets the lab page show the 2D chibi while CHIBI2D_ENABLED is off.
 */
export function pickChibi2d(rec: Chibi2dRecord | null | undefined, displayHeight: number, opts: { force?: boolean; dpr?: number } = {}): Chibi2dPick {
  if (!rec) return { kind: 'none' };
  const on = CHIBI2D_ENABLED || !!opts.force;
  const px = displayHeight * (opts.dpr ?? 2);
  if (on && rec.chibi2d?.url) {
    const thumb = rec.chibi2d.thumb && px <= CHIBI2D_SIZE.thumb[1];
    const [w, h] = thumb ? CHIBI2D_SIZE.thumb : CHIBI2D_SIZE.full;
    return { kind: 'chibi2d', url: thumb ? rec.chibi2d.thumb! : rec.chibi2d.url, w, h };
  }
  if (rec.cards) return { kind: 'cards', url: rec.cards, frame: { x: 0, y: 0, w: CARDS_FRAME.w, h: CARDS_FRAME.h }, sheet: { w: CARDS_FRAME.w * CARDS_FRAME.n, h: CARDS_FRAME.h } };
  return { kind: 'none' };
}

/** lab only: the fictional test people's files (apps/web/public/lab/chibi2d, heads/e2e/<id>/cards.webp) */
export function labChibi2dRecord(id: string, has2d: boolean): Chibi2dRecord {
  return {
    status: 'ready',
    chibi2d: has2d ? { url: `/lab/chibi2d/${id}.webp`, thumb: `/lab/chibi2d/${id}-t.webp` } : null,
    cards: `/lab/planet-mini/heads/e2e/${id}/cards.webp`,
  };
}
