import { cleanFit, registerHeadFit, type HeadFit } from './head3dFit';

/**
 * The member's own 3D head as the core serves it (`head3d` on the own profile, the public profile, the friend ring and chat members; stage 3B). Everything is
 * optional: a missing / failed / not-yet-made head is `null` and the plaza keeps today's stand-in head.
 */
export type Head3dInput = {
  state?: string | null;
  version?: number | null;
  urls?: { r?: string; m?: string; s?: string; card?: string } | null;
  fit?: { s?: number; dy?: number; dx?: number; yaw?: number } | null;
  colours?: { skin: string; hair: string } | null;
};
/** what the plaza loads: m = the full head (hero, near friends), s = the small head (far friends), the fit that seats it on the canonical body */
export type HeadAsset = { m: string; s: string | null; fit: HeadFit | null; version: number | null; colours: { skin: string; hair: string } | null };

/** a usable head: a ready head with an M tier; anything else = null (stand-in) */
export function headAssetOf(h: Head3dInput | null | undefined): HeadAsset | null {
  if (!h || h.state !== 'ready' || !h.urls?.m) return null;
  return { m: h.urls.m, s: h.urls.s ?? null, fit: cleanFit(h.fit), version: h.version ?? null, colours: h.colours ?? null };
}

/** registers the fit for every tier file of the head (loadHead reads it by url); call BEFORE the head is loaded */
export function registerHeadAsset(a: HeadAsset): void {
  registerHeadFit(a.m, a.fit);
  if (a.s) registerHeadFit(a.s, a.fit);
}
