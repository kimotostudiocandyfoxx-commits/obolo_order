/**
 * Meadow friend-tap cut-in: where the round work thumbnail goes (pure, no DOM; tested in cutinLayout.test.ts).
 *
 * The cut-in is a band near the TOP of the screen (above the hero and the characters, never in the thumb zone). The
 * round thumbnail (the friend's work, in a hand-painted brush ring) rises from the friend's back circle and sits on the
 * band's TOP edge, overlapping it a little. It must never cover the friend, the HUD or the thumb zone: each layout lists
 * candidate spots in order and the first one that collides with nothing wins; if none is free the last resort is the
 * corner furthest from the friend (clamped to the screen).
 */
export type Rect = { x: number; y: number; w: number; h: number };
export type LayoutKind = 'follow' | 'badge' | 'away';
export const LAYOUT_KINDS: readonly LayoutKind[] = ['follow', 'badge', 'away'];

export type LayoutCtx = {
  screen: { w: number; h: number };
  /** the tapped friend's sprite box in screen px (its projected head / body) */
  friend: Rect;
  /** HUD rectangles to keep clear (top bar, buttons, preview card ...) */
  hud: Rect[];
  /** the cut-in band (screen px) */
  band: Rect;
  /** thumbnail diameter (64-96) */
  d?: number;
};
export type Layout = {
  thumb: { cx: number; cy: number; d: number };
  /** the brush trail: from the friend's back circle up to the thumbnail (quadratic bezier) */
  trail: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number };
  /** true when no free spot existed and the last resort was used */
  fallback: boolean;
};

export const THUMB_D = 80;
export const EDGE = 8;
/** width of the face bust-up at the band's left end (px) */
export const FACE_W = 112;
/** the bottom part of the screen is the thumb zone (the hero and the controls) */
export const thumbZone = (s: { w: number; h: number }): Rect => ({ x: 0, y: s.h * 0.72, w: s.w, h: s.h * 0.28 });

export const hit = (a: Rect, b: Rect, pad = 0): boolean => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const boxOf = (cx: number, cy: number, d: number): Rect => ({ x: cx - d / 2, y: cy - d / 2, w: d, h: d });

/** the thumbnail's centre candidates for a layout, best first (x on the band's top edge, y = the edge) */
function candidates(kind: LayoutKind, c: LayoutCtx, d: number): { cx: number; cy: number }[] {
  const { screen: s, band, friend } = c;
  // the cut-in's own face bust-up fills the band's left end: the thumbnail never goes there
  const lo = Math.max(EDGE + d / 2, band.x + FACE_W + d / 2);
  const hi = s.w - EDGE - d / 2;
  const fx = friend.x + friend.w / 2;
  // the thumbnail's centre sits a little ABOVE the band's top edge: ~30 % of it overlaps the band
  const cy = band.y - d * 0.2;
  const left = lo;
  const right = band.x + band.w - d / 2 - 6;
  const x = (v: number) => clamp(v, lo, hi);
  if (kind === 'follow') return [{ cx: x(fx), cy }, { cx: x(fx > s.w / 2 ? fx - d : fx + d), cy }, { cx: x(fx > s.w / 2 ? left : right), cy }];
  if (kind === 'badge') return [{ cx: x(left), cy }, { cx: x(right), cy }];
  return [{ cx: x(fx < s.w / 2 ? right : left), cy }, { cx: x(fx < s.w / 2 ? left : right), cy }];
}

export function layoutCutin(kind: LayoutKind, c: LayoutCtx): Layout {
  const d = c.d ?? THUMB_D;
  const keep = [c.friend, ...c.hud, thumbZone(c.screen), { x: c.band.x, y: c.band.y - d, w: FACE_W, h: c.band.h + d }];
  const list = candidates(kind, c, d);
  let pick = list.find((p) => !keep.some((r) => hit(boxOf(p.cx, p.cy, d), r, 4)));
  const fallback = !pick;
  if (!pick) {
    // last resort: the corner of the band furthest from the friend
    pick = { cx: c.screen.w - EDGE - d / 2, cy: c.band.y - d * 0.2 };
  }
  const x0 = c.friend.x + c.friend.w / 2;
  const y0 = c.friend.y;
  // the trail leaves the top of the friend's back circle and bends towards the thumbnail
  return { thumb: { cx: pick.cx, cy: pick.cy, d }, trail: { x0, y0, cx: (x0 + pick.cx) / 2 + (pick.cx >= x0 ? -18 : 18), cy: (y0 + pick.cy) / 2, x1: pick.cx, y1: pick.cy + d / 2 }, fallback };
}

/** where the band goes: near the top, below the HUD bar, and never over the friend (if the friend is that high, the band stays, the thumbnail dodges) */
export function bandRect(screen: { w: number; h: number }, hudTop = 60): Rect {
  return { x: EDGE, y: hudTop + 60, w: screen.w - EDGE * 2, h: 128 };
}

// ---- the trigger guard -------------------------------------------------------------------------------------------

/** `?cutin=off` (or `0` / `false`) turns the feature off */
export function cutinEnabled(search: string): boolean {
  const v = new URLSearchParams(search).get('cutin');
  return !(v === 'off' || v === '0' || v === 'false');
}

/** one cut-in at a time: taps during an active one are ignored (never queued), plus a short cooldown after it ends */
export function createCutinGuard(opts: { ms: number; cooldownMs?: number }) {
  let until = 0;
  return {
    /** may a cut-in start at `now`? Starting it locks the guard until it has played and cooled down */
    tryStart(now: number): boolean {
      if (now < until) return false;
      until = now + opts.ms + (opts.cooldownMs ?? 250);
      return true;
    },
    reset() {
      until = 0;
    },
  };
}
