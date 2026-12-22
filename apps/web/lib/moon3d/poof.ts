/**
 * THE POOF (owner 12/22): the 3D -> 2D hand-over of a chat is covered by a cartoon cloud puff. Born in the 3D plaza round the two figures (camera-facing painted puffs, one instanced draw, the same
 * texture as the rocket's), growing until they hide the figures; at the PEAK the figures are swapped (3D hidden, the flat chat shown) and the very same puffs, now a DOM layer above the flat figures
 * (same picture, positions and sizes read from the 3D ones), shrink and fade away. Pure timing and placement here (tested); the world spawns them, Moon3DLab swaps and fades.
 */
export const POOF = {
  /** the puffs grow for this long, then the swap happens at the peak */
  peakMs: 240,
  /** the 2D puffs dissipate over this long after the swap */
  fadeMs: 380,
  /** puffs per figure */
  perFigure: 8,
  /** reduced motion / light mode: no puffs, only the old short cross-fade */
  reducedFadeMs: 160,
} as const;
export const poofTotalMs = (): number => POOF.peakMs + POOF.fadeMs;
/** which part of the poof a time (ms since it began) is in, and the 0..1 progress through that part */
export function poofPhase(t: number): { phase: 'grow' | 'fade' | 'done'; k: number } {
  if (t < POOF.peakMs) return { phase: 'grow', k: Math.max(0, t) / POOF.peakMs };
  if (t < POOF.peakMs + POOF.fadeMs) return { phase: 'fade', k: (t - POOF.peakMs) / POOF.fadeMs };
  return { phase: 'done', k: 1 };
}
/** the 2D puff's style at fade progress k (0 = the 3D puff's size and place .. 1 = gone): shrinks, rises a little, goes transparent late */
export function fadeStyle(k: number): { scale: number; rise: number; opacity: number } {
  const x = Math.min(1, Math.max(0, k)), e = 1 - Math.pow(1 - x, 2);
  return { scale: 1 - 0.8 * e, rise: e === 0 ? 0 : -0.18 * e, opacity: x < 0.45 ? 1 : 1 - (x - 0.45) / 0.55 };
}
export type PuffSpot = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; s0: number; s1: number };
/**
 * Where one figure's puffs are born: a ring round its body in the plane facing the camera, pushed a little toward the camera so they stand IN FRONT of it (depth-correct, they hide it), starting
 * small and growing to cover the body. `h` = the figure's height, (x, z) its feet, `cam` the camera's ground position. `rnd` 0..1 (a seeded generator for tests).
 */
export function poofSpots(feet: { x: number; z: number }, h: number, cam: { x: number; z: number }, n: number, rnd: () => number): PuffSpot[] {
  let tx = cam.x - feet.x, tz = cam.z - feet.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; // toward the camera
  const rx = -tz, rz = tx; // across the view
  const out: PuffSpot[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const ox = Math.cos(a) * h * 0.34, oy = h * (0.5 + Math.sin(a) * 0.38), toward = h * (0.28 + rnd() * 0.12);
    out.push({
      x: feet.x + rx * ox + tx * toward, y: Math.max(0.05 * h, oy), z: feet.z + rz * ox + tz * toward,
      vx: rx * ox * 0.5, vy: (oy - h * 0.5) * 0.4, vz: rz * ox * 0.5,
      life: (POOF.peakMs + POOF.fadeMs) / 1000 * 1.3, s0: h * 0.34, s1: h * (0.78 + rnd() * 0.18),
    });
  }
  return out;
}
