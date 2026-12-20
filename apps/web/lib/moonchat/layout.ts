/**
 * Where things stand in the Moon chat (owner 12/20): the 2D figure STANDS on the ground — its feet sit on a floor line (in the lab: a fixed line in
 * the lower third; in the Moon: the projected screen position of the 3D friend's feet, passed as `feet`) — and the text lives in the UPPER part of
 * the screen (the dark night sky), above / beside the head, never over the bright floor. Pure numbers (fractions of the stage in, pixels out), tested.
 */
export type Feet = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };
export type GroundLayout = {
  compact: boolean;
  small: boolean;
  figH: number;
  figW: number;
  /** the picture's box: left / top; its bottom edge is the floor line */
  figLeft: number;
  figTop: number;
  feetX: number;
  floorY: number;
  /** the scrollable timeline of lines (upper part of the screen) */
  text: Rect;
  /** the base font size of a line */
  base: number;
};

/**
 * THE 3D -> 2D ALIGNMENT (owner 12/20: the flat figure appeared far from where the 3D friend stood). The 3D friend on screen is a head-top y, a boots y and a centre x (px of the
 * stage: moonWorld chatRect). The picture is 512 x 768 with a transparent margin above the hair and under the boots: `art` = the first / last opaque row as fractions of its height
 * (components/moonchat/opaque.ts). The figure is sized so its PAINTED height is the friend's on screen, its boots are on the friend's boots line and its centre is the friend's:
 *   figH = (bottom - top) / (art.feet - art.top)      box top = bottom - figH * art.feet      floorY = bottom      feetX = cx
 * so 3D friend and flat figure overlap exactly at the hand-over (one frame swap, no slide, no cross-fade of two different bodies).
 */
export type FigAlign = { cx: number; top: number; bottom: number };
export type ArtBox = { top: number; feet: number };
export function alignedFigure(a: FigAlign, art: ArtBox): { figH: number; figW: number; figLeft: number; figTop: number; floorY: number; feetX: number } {
  const span = Math.max(0.2, art.feet - art.top);
  const figH = Math.max(8, a.bottom - a.top) / span;
  const figW = (figH * 512) / 768;
  return { figH, figW, figLeft: a.cx - figW / 2, figTop: a.bottom - figH * art.feet, floorY: a.bottom, feetX: a.cx };
}

export function groundLayout(o: { w: number; h: number; bottomUi: number; feet?: Feet | null; figFrac?: number; align?: { a: FigAlign; art: ArtBox } | null }): GroundLayout {
  const { w, h } = o;
  const compact = w < 760;
  const small = h < 640;
  // the floor line: a fixed line in the lower third (the composer sits below it) unless the 3D friend's projected feet are given
  const al = o.align ? alignedFigure(o.align.a, o.align.art) : null;
  const feetX = al ? al.feetX : (o.feet ? o.feet.x : compact ? 0.5 : 0.24) * w;
  const floorY = al ? al.floorY : (o.feet ? o.feet.y : compact ? (small ? 0.62 : 0.6) : 0.78) * h;
  const frac = o.figFrac ?? (compact ? (small ? 0.27 : 0.3) : 0.62);
  const figH = al ? al.figH : Math.min(frac * h, floorY - 0.1 * h);
  const figW = (figH * 512) / 768;
  const figLeft = feetX - figW / 2;
  const figTop = floorY - figH;
  let text: Rect;
  if (compact) {
    // above the head, across the screen
    const top = Math.round(0.05 * h);
    text = { left: 16, top, width: w - 32, height: Math.max(80, figTop - top - 6) };
  } else {
    // right of the figure, from the top of the sky down to above the composer
    const left = Math.max(feetX + figW / 2 * 0.9 + 20, 0.44 * w);
    // a fixed height: about the top 45 % of the screen (the dark sky), well clear of the composer
    const top = 40;
    text = { left, top, width: Math.max(260, w - left - 28), height: Math.max(120, Math.min(0.45 * h, h - o.bottomUi - 12) - top) };
  }
  return { compact, small, figH, figW, figLeft, figTop, feetX, floorY, text, base: compact ? (small ? 20 : 24) : 32 };
}
