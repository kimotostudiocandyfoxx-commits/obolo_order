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

/**
 * The flight lens: a flier above a tiny-planet ground (Jupiter's giant forest). Same idea as the Uranus town — the flat world is
 * wrapped onto a sphere whose top is the player — but bigger, because you fly high above it. `curve` 0..1 (skin.lens.curve) →
 * the sphere's radius in world units (0 → 520 almost flat, 0.5 → ~170, 1 → 80).
 */
export function flightRadius(curve: number): number {
  const c = Math.min(1, Math.max(0, curve));
  return 80 + 440 * (1 - c) * (1 - c);
}

/**
 * A flat-world point (x, y, z) wrapped onto the planet whose top is (cx, cz): arc length along the ground, heights along the
 * sphere's normal. The GPU does the same in bend.ts (keep the two identical; same maths as the Uranus town's bendPoint).
 */
export function bendPoint(cx: number, cz: number, x: number, y: number, z: number, R: number): [number, number, number] {
  const rx = x - cx;
  const rz = z - cz;
  const d = Math.hypot(rx, rz);
  if (d < 1e-5) return [x, y, z];
  const a = d / R;
  const rr = R + y;
  const s = (rr * Math.sin(a)) / d;
  return [cx + rx * s, rr * Math.cos(a) - R, cz + rz * s];
}
