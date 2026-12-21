/**
 * The sky planets' LOOK as pure data and maths (?sky=1), separate from three.js so it is testable:
 *  - SKY_PAL: the colours of each sky planet, taken from the app's own 惑星ジャンプ art (the painted globes public/planet-picker/<id>.webp, the watercolour discs public/ui/planets/wc and
 *    lib/planet/planets.ts `paint`), so the big sky planet and the small planet icon read as the same planet. See design/spec/moon-core/SKY-PLANET-LOOK.md.
 *  - skyEntrance: how a planet appears (fade + a gentle rise + a slow 0.92 -> 1 grow). ONE uniform scale, never per axis: the squash the owner saw came from the dome group's non-uniform
 *    entrance scale leaking into the sky meshes through modelMatrix (skyBg now ignores every parent transform).
 *  - skyLayout: where the planet sits (radius and centre, in sky units) for a screen size.
 */
export const SKY_PAL = {
  /** the watercolour discs (public/ui/planets/wc, owner 2026-12-21 reference): Moon pale blue-grey / white with lighter soft craters */
  moon: { white: '#eff0ef', pale: '#e7eaec', grey: '#cbd0d7', blue: '#b9c5d8', shade: '#a9b4c8', crater: '#f6f8f9' },
  /** Jupiter: fresh green (#9ab87a .. #e2efc2) with lighter horizontal bands */
  jupiter: { light: '#e2efc2', pale: '#d1e4ae', mid: '#a8c98a', deep: '#8fb070', dark: '#789c5e' },
  /** Mercury: teal / mint on top (#a4dcc7 #b4e4cf), cream and sand swirls below (#e0dcb8 #e4e5c7) */
  mercury: { mint: '#b4e4cf', teal: '#8fd3c0', deep: '#5fb5a3', cream: '#f0ecd0', sand: '#e0dcb8', sandDeep: '#cfc596' },
} as const;
export const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** a planet's entrance at progress p (0..1, already eased by the caller): opacity, rise (fraction of the radius, 0 when settled) and ONE uniform scale 0.92 -> 1. Reduced motion: no motion, a plain fade */
export function skyEntrance(p: number, reduced: boolean): { fade: number; rise: number; scale: number } {
  const t = clamp01(p), e = 1 - Math.pow(1 - t, 3);
  if (reduced) return { fade: t, rise: 0, scale: 1 };
  return { fade: clamp01((t - 0.04) / 0.8), rise: (1 - e) * 0.22, scale: 0.92 + 0.08 * e };
}

export const SKY_FOV = 36, SKY_DIST = 10;
export type SkyPos = 'top' | 'bottom';
/**
 * The BOTTOM layout (default; owner 2026-12-21): the planet's top edge is at `top` of the screen height from the top, so about a third of the screen is the planet; the neighbours peek in from both sides. The thumbnail rows are
 * raised a little (`rowDrop` is negative = up, in degrees) and the planet title sits just above the planet (`SKY_BOT.titleBottom`, a CSS length from the bottom). `zoneTop`: a press below this fraction of the height can swipe the planets.
 */
export const SKY_BOT = { top: 0.66, zoneTop: 0.64, rowDrop: -3, rowDropWide: 5, titleBottom: 'calc(34% + 14px)', toastBottom: 'calc(9% + 8px)',
  /** wide screens (iPad landscape): the planet sits lower and smaller, so the big thumbnails and the title above it have room */
  topWide: 0.8, zoneTopWide: 0.78, titleBottomWide: 'calc(20% + 10px)', toastBottomWide: 'calc(9% + 8px)' } as const;
export const skyIsWide = (W: number, H: number) => W >= H * 0.8;
/** the planet's top edge as a fraction of the height from the top (bottom layout) */
export const skyBotTop = (W: number, H: number) => (skyIsWide(W, H) ? SKY_BOT.topWide : SKY_BOT.top);
/** the TOP layout (`?skypos=top`, kept for comparison): a whole planet near the top edge; the rows are lowered by `rowDrop` degrees */
export const SKY_TOP = { diam: 0.27, margin: 0.02, rowDrop: 12, rowDropWide: 19, zoneBottom: 0.31 } as const;
/** the planet's radius R and centre height cy (sky units at distance SKY_DIST), the slide spacing and the viewport's half extents */
export function skyLayout(W: number, H: number, pos: SkyPos = 'bottom') {
  const tan = Math.tan((SKY_FOV * Math.PI) / 360), halfH = SKY_DIST * tan, halfW = halfH * (W / H), portrait = W / H < 0.8;
  if (pos === 'top') {
    const R = Math.min(SKY_TOP.diam * halfH, halfW * 0.58), cy = halfH - (SKY_TOP.margin * 2 * halfH) - R, spacing = 2 * R * (portrait ? 1.1 : 1.45);
    return { tan, halfH, halfW, R, cy, spacing, space: spacing / (2 * halfW), portrait };
  }
  // bottom: phones are limited by the width (82 % of it), tablets by the height; wide screens get a calmer planet with the neighbours fully visible beside it
  const R = portrait ? Math.min(halfW * 0.82, halfH * 0.42) : Math.min(halfH * 0.46, halfW * 0.3);
  const topY = halfH - skyBotTop(W, H) * 2 * halfH, spacing = portrait ? 2 * R * 0.97 : 2 * R * 1.45;
  return { tan, halfH, halfW, R, cy: topY - R, spacing, space: spacing / (2 * halfW), portrait };
}
/** is a press (canvas px) in the area where a horizontal swipe changes the planet: the band round the planet */
export const skyZoneHit = (y: number, H: number, pos: SkyPos = 'bottom', W = 0): boolean => (pos === 'top' ? y >= 0 && y <= H * SKY_TOP.zoneBottom : y >= H * (W > 0 && skyIsWide(W, H) ? SKY_BOT.zoneTopWide : SKY_BOT.zoneTop) && y <= H);
/** the on-screen size (px) of a disc of radius r at world (x, y, -SKY_DIST) under the sky's own perspective (the same matrix skyBg builds): the ratio w / h must be ~1 (a sphere, not an oval) */
export function skyDiscPx(W: number, H: number, x: number, y: number, r: number): { w: number; h: number } {
  const tan = Math.tan((SKY_FOV * Math.PI) / 360), xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; xs.push(((px / (SKY_DIST * tan * (W / H))) * W) / 2); ys.push(((py / (SKY_DIST * tan)) * H) / 2); }
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
