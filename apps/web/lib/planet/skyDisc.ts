import type { SkyDiscSpec } from './planets';

/**
 * Where the planet floating in a plaza's sky sits on the screen (owner 2026-12-19: it was high on the left where the thumb does not reach;
 * now a bit to the right at a moderate height). Pure: the canvas (components/meadow/MeadowCanvas.tsx) turns the spot into a direction from
 * the camera every frame, so the disc stays painted far away in the sky (nearer things still hide it, R-LOOK-11) but always shows at
 * the same place on the screen, whatever the screen class.
 *
 *   wanted     (u * w, v * h), diameter size * 390 * uiScale (the reference phone, grown like the HUD)
 *   HUD        kept clear of the right column (map, home, map tokens: MeadowLab, 80 x 180 css px times uiScale from the top right) and
 *              the pouch (top left): the disc slides left of the column, or below it when the sky has room there
 *   clouds     it hangs above the far cloud band on the horizon (cloudTopY, the band's top projected on the screen); the band may cover the
 *              lower ~30 % of the ball (it rises behind the clouds; nearer hides farther, R-LOOK-11); on a very short landscape screen it
 *              shrinks (not below MIN_D) rather than cross the top HUD line
 */
export type DiscSpot = { x: number; y: number; d: number };
export const MIN_D = 56;
/** the right HUD column of the plaza (components/meadow/MeadowLab.tsx: the round map 70, then two 42 tokens), css px at uiScale 1 */
export const HUD_RIGHT = { w: 84, h: 186 } as const;
/** the pouch token at the top left */
export const HUD_LEFT = { w: 64, h: 64 } as const;

export function skyDiscSpot(t: { w: number; h: number; uiScale: number; safeTop?: number }, spec: Pick<SkyDiscSpec, 'u' | 'v' | 'size'>, cloudTopY: number): DiscSpot {
  const k = t.uiScale, top = (t.safeTop ?? 0) + 10;
  const colW = HUD_RIGHT.w * k, colH = top + HUD_RIGHT.h * k;
  const pad = 8 * k;
  let d = Math.max(MIN_D, spec.size * 390 * k);
  // the sky band: from just under the top edge down to the far clouds, which may cover the lower ~30 % of the ball (it rises behind them)
  const skyTop = top + pad, sky = () => Math.min(t.h * 0.6, cloudTopY + d * 0.3);
  // never taller than ~80 % of the sky band (short landscape phones), never below the tap minimum
  d = Math.max(MIN_D, Math.min(d, (sky() - skyTop) * 0.8));
  const r = d / 2, skyBot = sky();
  let x = spec.u * t.w, y = spec.v * t.h;
  // vertical: inside the sky band
  y = Math.max(skyTop + r, Math.min(skyBot - r, y));
  // the right HUD column: if the disc would touch it, slide left of it (or, when the sky below the column has room, sit below it)
  const touchesCol = x + r > t.w - colW - pad && y - r < colH + pad;
  if (touchesCol) {
    const below = colH + pad + r;
    if (below + r <= skyBot && x + r <= t.w - pad) y = below;
    else x = t.w - colW - pad - r;
  }
  // the pouch (top left)
  if (x - r < HUD_LEFT.w * k + pad && y - r < top + HUD_LEFT.h * k + pad) x = HUD_LEFT.w * k + pad + r;
  // on the screen
  x = Math.max(r + pad, Math.min(t.w - r - pad, x));
  return { x: Math.round(x), y: Math.round(y), d: Math.round(d) };
}

/** the tap target round the disc: generous (owner: >= 56 px) — the disc plus a margin, at least 56 px across */
export const discTapR = (d: number): number => Math.max(28, d / 2 + 12);

/** the spot of the sky planet in the plaza on screen now (set by the meadow canvas, null when no plaza shows): the warp hint points at it */
let live: DiscSpot | null = null;
export const liveSkyDisc = (): DiscSpot | null => live;
export const setLiveSkyDisc = (d: DiscSpot | null): void => void (live = d);
