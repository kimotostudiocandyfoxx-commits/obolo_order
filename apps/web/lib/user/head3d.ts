import { cleanFit, registerHeadFit, type HeadFit } from './head3dFit';
import { oklabToRgb, robePalette } from '@/lib/memberColor/robeRecolour';
import { isMemberColorId } from '@/lib/planet/memberColor';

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
export type HeadAsset = { m: string; s: string | null; fit: HeadFit | null; version: number | null; colours: { skin: string; hair: string } | null; /** the robe colour (hex) of the member's colour, or null (the texture's own red) */ robe: string | null };

/** the 3D robe colour of a member colour: the same 'strong' tone the 2D figure's recolour uses (lib/memberColor/robeRecolour.ts), as a hex */
export function robeHexOf(memberColor: string | null | undefined): string | null {
  if (!isMemberColorId(memberColor)) return null;
  const [L, a, b] = robePalette(memberColor).strong;
  return '#' + oklabToRgb(L, a, b).map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** a usable head: a ready head with an M tier; anything else = null (stand-in) */
export function headAssetOf(h: Head3dInput | null | undefined, memberColor?: string | null): HeadAsset | null {
  if (!h || h.state !== 'ready' || !h.urls?.m) return null;
  return { m: h.urls.m, s: h.urls.s ?? null, fit: cleanFit(h.fit), version: h.version ?? null, colours: h.colours ?? null, robe: robeHexOf(memberColor) };
}

/** registers the fit for every tier file of the head (loadHead reads it by url); call BEFORE the head is loaded */
export function registerHeadAsset(a: HeadAsset): void {
  registerHeadFit(a.m, a.fit);
  if (a.s) registerHeadFit(a.s, a.fit);
}
