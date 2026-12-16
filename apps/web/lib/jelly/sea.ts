/**
 * The water a Mercury jelly swims in (pure maths, no DOM; tested): where the surface is, how a spreading ring fades and
 * grows, and the few drops thrown up when a jelly surges or is tapped. Painted colours only (no glow).
 */
export const SEA = {
  /** the surface, below the bell's centre by this share of the bell's height (about 60 % of the bell stays out) */
  level: -0.14,
  /** how strong the jelly looks under the water (alpha at the surface), and the sideways ripple there (px per 120 px of width) */
  under: 0.97,
  refract: 1.1,
  /** the sea's blue over the part under the surface: at the surface and deep */
  tint0: 'rgba(40,92,176,0.12)',
  tint1: 'rgba(14,34,104,0.46)',
  /** the thin sheet of water over the bell's foot */
  sheet0: 'rgba(170,205,245,0.28)',
  sheet1: 'rgba(40,80,150,0)',
};

/** the surface height at x (CSS px) at time t: two slow waves; flat when motion is reduced */
export function waterY(y0: number, x: number, t: number, still: boolean): number {
  if (still) return y0;
  return y0 + Math.sin(x * 0.05 + t * 1.5) * 1.1 + Math.sin(x * 0.13 - t * 1.9) * 0.7;
}

export interface Splash {
  x: number;
  t0: number;
  life: number;
  /** 0..1: how strong (a surge is 0.7, a tap 1, a small dip 0.4) */
  power: number;
}

/** a ring's age as 0..1 */
export const ringAge = (s: Splash, t: number) => Math.max(0, Math.min(1, (t - s.t0) / s.life));
/** a ring's radius: opens fast, then slowly (px) */
export function ringRadius(s: Splash, t: number, U: number): number {
  const a = ringAge(s, t);
  return U * (0.5 + (0.45 + 0.35 * s.power) * (1 - Math.pow(1 - a, 2)));
}
export function ringAlpha(s: Splash, t: number): number {
  const a = ringAge(s, t);
  return (0.2 + 0.4 * s.power) * Math.pow(1 - a, 1.4);
}

export interface Drop { x: number; y: number; vx: number; vy: number; r: number }
/** drops fly on a parabola and are gone when they fall back to the surface (`land` is told where) */
export function dropsStep(drops: Drop[], dt: number, y0: number, land: (x: number, y: number) => void) {
  const g = 520;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.vy += g * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.y > y0 && d.vy > 0) {
      if (d.r > 1.9) land(d.x, y0);
      drops.splice(i, 1);
    }
  }
}
