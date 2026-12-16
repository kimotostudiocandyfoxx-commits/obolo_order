/**
 * The trip lens: how strongly a trip's ground is wrapped into a small planet (a fisheye feel). One shared parameter,
 * `lens`, 0..1 — 0 is flat ground, 1 is a tiny ball. Trips take it from the page (?lens=0.5) and turn it into whatever
 * their renderer needs (the Uranus town: the sphere radius its vertex shader wraps the town onto).
 */
export const LENS_DEFAULT = 0.5;

/** lens 0..1 → radius of the planet in world units (0 → 58, 0.5 → 22, 1 → 10) */
export function lensRadius(lens: number): number {
  const l = Math.min(1, Math.max(0, lens));
  return 10 + 48 * (1 - l) * (1 - l);
}

/** the lens from a query string (?lens=0.7), else the default */
export function readLens(search: string): number {
  const v = Number(new URLSearchParams(search).get('lens'));
  return Number.isFinite(v) && new URLSearchParams(search).has('lens') ? Math.min(1, Math.max(0, v)) : LENS_DEFAULT;
}
