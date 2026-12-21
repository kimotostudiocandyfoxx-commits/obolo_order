/**
 * The sky planets' LOOK as pure data and maths (?sky=1), separate from three.js so it is testable:
 *  - SKY_PAL: the colours of each sky planet, taken from the app's own 惑星ジャンプ art (the painted globes public/planet-picker/<id>.webp, the watercolour discs public/ui/planets/wc and
 *    lib/planet/planets.ts `paint`), so the big sky planet and the small planet icon read as the same planet. See design/spec/moon-core/SKY-PLANET-LOOK.md.
 *  - skyEntrance: how a planet appears (fade + a gentle rise + a slow 0.92 -> 1 grow). ONE uniform scale, never per axis: the squash the owner saw came from the dome group's non-uniform
 *    entrance scale leaking into the sky meshes through modelMatrix (skyBg now ignores every parent transform).
 *  - skyLayout: where the planet sits (radius and centre, in sky units) for a screen size.
 */
export const SKY_PAL = {
  /** the Moon: planet jump's Moon icon is silver-white / pearl grey (wc #d6dbe2 .. #eff0ef) with ice-blue shade in the painted globe (#90abd9 #c4cfe5); the strip's own colour is lavender #e3d9f0 */
  moon: { light: '#f1eee8', cream: '#e6dfd2', grey: '#c3c5cf', lav: '#b9b0d6', mare: '#8f93ae', deep: '#6f7396', rim: '#d8d2ee' },
  /** Jupiter: the painted globe is cream and orange stripes (#f8d88f #e6b766 #e49840 #9c5c26) with forest-green belts; the warp disc paint is JUPITER_BANDS (cream/peach) with spot #d58b6a */
  jupiter: { cream: '#f7e8d6', peach: '#efcfae', gold: '#f2c779', orange: '#e49840', brown: '#a8672e', green: '#6f9a52', greenDark: '#4b6b3a', spot: '#d58b6a', swirl: '#f6d58a' },
  /** Mercury: the painted globe is a deep night sea (#0c2758 #14407f #33669f), white foam (#dcddd3), a green-violet aurora; the disc is mint #a4dcc7 + sand #e0dcb8 (planetColor mint #8FD3C0) */
  mercury: { deep: '#0c2758', sea: '#14407f', mid: '#33669f', light: '#7facc1', foam: '#e6e7dc', mint: '#8fd3c0', violet: '#8c7bd0', sand: '#e0dcb8' },
} as const;

export const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** a planet's entrance at progress p (0..1, already eased by the caller): opacity, rise (fraction of the radius, 0 when settled) and ONE uniform scale 0.92 -> 1. Reduced motion: no motion, a plain fade */
export function skyEntrance(p: number, reduced: boolean): { fade: number; rise: number; scale: number } {
  const t = clamp01(p), e = 1 - Math.pow(1 - t, 3);
  if (reduced) return { fade: t, rise: 0, scale: 1 };
  return { fade: clamp01((t - 0.04) / 0.8), rise: (1 - e) * 0.22, scale: 0.92 + 0.08 * e };
}

export const SKY_FOV = 36, SKY_DIST = 10, SKY_TOP_F = 0.72;
/** the planet's radius R and centre height cy (sky units at distance SKY_DIST), the slide spacing and the viewport's half extents */
export function skyLayout(W: number, H: number) {
  const tan = Math.tan((SKY_FOV * Math.PI) / 360), halfH = SKY_DIST * tan, halfW = halfH * (W / H), portrait = W / H < 0.8;
  const R = portrait ? halfW * 0.85 : Math.min(halfH * 0.95, halfW * 0.45);
  const topY = halfH - SKY_TOP_F * 2 * halfH;
  return { tan, halfH, halfW, R, cy: topY - R, spacing: 2 * R, space: (2 * R) / (2 * halfW), portrait };
}
/** the on-screen size (px) of a disc of radius r at world (x, y, -SKY_DIST) under the sky's own perspective (the same matrix skyBg builds): the ratio w / h must be ~1 (a sphere, not an oval) */
export function skyDiscPx(W: number, H: number, x: number, y: number, r: number): { w: number; h: number } {
  const tan = Math.tan((SKY_FOV * Math.PI) / 360), xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; xs.push(((px / (SKY_DIST * tan * (W / H))) * W) / 2); ys.push(((py / (SKY_DIST * tan)) * H) / 2); }
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
