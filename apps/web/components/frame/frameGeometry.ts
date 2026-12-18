/**
 * The winged round wooden frame (client 2026-12-18 concept: a warm polished wooden ring holding a work, a cream name plate on its lower edge, a small pair of
 * soft white feathery wings on both sides). One shared geometry for every place that shows it: the tap card, the idle frames floating behind the friends'
 * heads in the meadow and the sky islands, My Tree's interior, Showtime. All numbers are fractions of the RING DIAMETER D (a frame's box is `W = 1.6 D` wide
 * and `H = 1.16 D` tall: the ring centred on x, y = 0.5 D; the plate hangs over the lower edge; the wings reach out to the sides).
 * Generated art (a theme's `art.frame` / `art.wing`, e.g. public/frame/jupiter/*.webp) is placed by the same geometry; without art the DOM/SVG drawing in WingedContainer is used.
 */
export const FRAME_GEO = {
  /** box of one frame, in D */
  box: { w: 1.6, h: 1.16 },
  /** the ring's centre in the box (D), and the picture hole's radius (D) */
  ring: { cx: 0.8, cy: 0.5, hole: 0.435, outer: 0.5 },
  /** the name plate (D): centred on x, over the ring's lower edge */
  plate: { cx: 0.8, y: 0.9, w: 0.7, h: 0.2 },
  /** a wing's size (D), where its root sits (D from the ring centre) and its rest angle (deg, outward tilt) */
  wing: { w: 0.42, h: 0.48, rootX: 0.46, rootY: -0.04, angle: 22 },
} as const;

export const frameBox = (d: number) => ({ w: d * FRAME_GEO.box.w, h: d * FRAME_GEO.box.h });
