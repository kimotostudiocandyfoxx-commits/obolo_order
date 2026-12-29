/**
 * The fly-away and the hover of the launch item, as pure poses (tested; the 3D card in components/moon3d/furnitureWorld.ts only places itself on them).
 * Units: avatar heights, +z toward the camera, the sky is up and far (-z). `u` is the flight's progress 0..1.
 *   pop     (u < POP)  the card appears over the piece and rises a hand's width, scaling up
 *   depart  (u >= POP) it leaves on a small arc toward its planet's place in the sky (the planet's `az`, lib/moon3d/planets.ts), accelerating (ease-in), shrinking a little, fading at the very end
 *   reduced motion: no arc and no trail: the card rises a little straight up while it fades out (REDUCED seconds)
 * No glow, no bloom: only position, size and opacity.
 */
export const FLY = { s: 1.7, reducedS: 0.5, pop: 0.16, trailLife: 0.55, size: 0.5, rise: 15, back: 22, side: 30, arc: 1.2 } as const;
export type FlyIn = { x: number; z: number; h: number; /** the planet's azimuth in the sky (radians to the left of straight ahead; lib/moon3d/planets.ts) */ azTo: number; reduced: boolean };
export type Pose = { x: number; y: number; z: number; /** the card's edge, avatar heights */ s: number; /** opacity 0..1 */ a: number };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - (1 - v) * (1 - v);
export function flyPose(uIn: number, i: FlyIn): Pose {
  const u = clamp01(uIn), top = i.h + 0.55;
  if (i.reduced) return { x: i.x, y: top + 1.4 * easeOut(u), z: i.z, s: FLY.size, a: 1 - u * u };
  if (u < FLY.pop) { const k = easeOut(u / FLY.pop); return { x: i.x, y: i.h + 0.1 + 0.45 * k, z: i.z, s: FLY.size * k, a: 1 }; }
  const v = clamp01((u - FLY.pop) / (1 - FLY.pop)), e = v * v * (1.4 - 0.4 * v); // ease-in, gentle
  return { x: i.x - i.azTo * FLY.side * e, y: top + FLY.rise * e + FLY.arc * Math.sin(Math.PI * v), z: i.z - FLY.back * e, s: FLY.size * (1 - 0.3 * v), a: v > 0.8 ? clamp01(1 - (v - 0.8) / 0.2) : 1 };
}
/** while the core call is on its way the card hovers over the piece: it pops in and bobs a hair (still when reduced) */
export function hoverPose(t: number, h: number, reduced: boolean): { y: number; s: number } {
  const pop = clamp01(t / 0.25);
  return { y: h + 0.55 + (reduced ? 0 : 0.05 * Math.sin(t * 4)), s: FLY.size * easeOut(pop) };
}
