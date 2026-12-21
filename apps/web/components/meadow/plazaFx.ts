import type * as THREE from 'three';
import type { createBrushFx } from './extras';

/**
 * The PLAZA FRIEND FX API (owner 12/19): the one shared, instanced vanish / appear for friends (and anything else that comes and goes in a scene). A friend that is collected
 * vanishes (brush strokes peel it away from the top, drifting up and toward the pouch, a small white pop); a friend that comes into range (or is born as a replacement) APPEARS
 * rising from below (strokes sweep up from the ground and build it, the figure itself overshoots and settles). Strokes and tiny flat white dabs only: no glow, no new meshes
 * (everything goes into the brush fx's single instanced draw, capped at 200 dabs).
 *
 *   const pf = createPlazaFx(fx, cam, planetId)
 *   pf.playAppear({ x, y, z })      // y = the figure's foot height; h defaults to a friend's height
 *   pf.playVanish({ x, y, z })
 *   appearScale(t) / vanishScale(p) // the figure's own scale over its life (t, p = 0..1 progress): multiply the figure's size by it
 * Robust for many events at once: events start staggered (one per 90 ms, at most 6 waiting), the stroke count shrinks as dabs pile up, and above MAX_INFLIGHT dabs a call is
 * dropped (it returns false: the caller still scales the figure). Reduced motion: nothing is drawn, the caller's scale fade is all there is (pass `reduced`).
 * Streaming by distance (Mercury / Jupiter worker): friends beyond a radius are not drawn at all; one entering the radius: playAppear + appearScale; one leaving: playVanish + vanishScale.
 */
export type BrushFx = ReturnType<typeof createBrushFx>;
export const MAX_INFLIGHT = 150;
export const FRIEND_H = 2.375; // FIG * 0.95
export const JUPITER_PAL = ['#f7a9c0', '#c9b6f2', '#fff1c2', '#a9d8f0', '#f2b66a'];
export const MERCURY_PAL = ['#9fe0cf', '#f7efe3', '#ff9f8f', '#d9f0ee', '#bfe9e0'];
export const paletteOf = (planetId: string): string[] => (planetId === 'mercury' ? MERCURY_PAL : JUPITER_PAL);

/** a replacement / entering figure: 0..1 progress -> scale, with a small overshoot and settle */
export const appearScale = (t: number) => (t >= 1 ? 1 : t <= 0 ? 0 : 1 + 2.6 * Math.pow(t - 1, 3) + 1.6 * Math.pow(t - 1, 2));
/** a collected / leaving figure: a crisp cut (owner 12/19): full for the first ~40% of its 0.16 s, then snapped out; the burst of strokes carries the moment */
export const vanishScale = (p: number) => { const t = Math.min(1, Math.max(0, (p - 0.4) / 0.3)); return 1 - t * t * (3 - 2 * t); };

export function createPlazaFx(fx: BrushFx | null, cam: THREE.Camera, planetId: string, opts: { reduced?: boolean } = {}) {
  const pal = paletteOf(planetId);
  const basis = () => {
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    const l = Math.hypot(e[0], e[2]) || 1;
    return { rx: e[0] / l, rz: e[2] / l };
  };
  const ok = () => !!fx && !opts.reduced && fx.live() < MAX_INFLIGHT;
  return {
    playAppear(p: { x: number; y: number; z: number }, h = FRIEND_H, palette = pal, more?: { area?: number; count?: number }): boolean {
      if (!ok()) return false;
      fx!.appear(p.x, p.y, p.z, h, palette, basis(), more);
      return true;
    },
    playVanish(p: { x: number; y: number; z: number }, h = FRIEND_H, palette = pal): boolean {
      if (!ok()) return false;
      fx!.vanish(p.x, p.y, p.z, h, palette, basis());
      return true;
    },
    /** 激推しモード: a brush stroke from a friend into the hero (dropped, like the others, when many dabs are in flight) */
    playPull(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, palette = pal): boolean {
      if (!ok()) return false;
      fx!.pull([from.x, from.y, from.z], [to.x, to.y, to.z], palette, basis());
      return true;
    },
    inFlight: () => (fx ? fx.live() : 0),
  };
}
