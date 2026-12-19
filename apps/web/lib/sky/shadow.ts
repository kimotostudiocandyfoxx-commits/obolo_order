/**
 * The flier's shadow in the sky (owner 12/19: on the way down it slid to an odd place, off My Jupiter): straight below the hero, on what
 * is really there. Over an island (a live one, or home) it lies on the island's top; elsewhere (the cloud sea / the water, far below)
 * it is too far to show and is faded out. Nearer the surface it is smaller and darker; higher, wider and fainter, gone past SHADOW_FADE.
 * Pure, tested (shadow.test.ts).
 */
export const SHADOW_FADE = 105;
/** the island top's height (components/sky/skyCam.ts ISLAND_TOP; kept here so this stays free of the three.js scene) */
const TOP = 22;
/** the cloud sea under the sky and the sea's surface on Mercury */
export const CLOUD_Y = 9.5;

export function heroShadowAt(x: number, z: number, heroY: number, islands: readonly { x: number; z: number; r: number }[], floorY = CLOUD_Y): { y: number; k: number; size: number } {
  let y = floorY;
  for (const s of islands) if (Math.hypot(s.x - x, s.z - z) < s.r * 0.92) (y = TOP + 0.25);
  const h = Math.max(0, heroY - y);
  const k = Math.max(0, Math.min(1, 1 - h / SHADOW_FADE));
  return { y, k: k * k * (3 - 2 * k), size: 3.2 + h * 0.09 };
}
