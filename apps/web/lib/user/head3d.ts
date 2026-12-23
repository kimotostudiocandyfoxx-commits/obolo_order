import { cleanFit, registerHeadFit, type HeadFit } from './head3dFit';
import { DEFAULT_ROBE_STYLE, isRobeStyle, type RobeStyle } from '@/lib/memberColor/robeRecolour';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';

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
export type HeadAsset = { m: string; s: string | null; fit: HeadFit | null; version: number | null; colours: { skin: string; hair: string } | null; /** the member colour + robe style for the 3D robe recolour, or null */ mc: { color: MemberColorId; style: RobeStyle } | null };

/** the member's colour + robe style for the 3D robe recolour, or null (the texture's own red) */
export function mcOf(memberColor: string | null | undefined, robeStyle: string | null | undefined): { color: MemberColorId; style: RobeStyle } | null {
  return isMemberColorId(memberColor) ? { color: memberColor, style: isRobeStyle(robeStyle) ? robeStyle : DEFAULT_ROBE_STYLE } : null;
}

/** a usable head: a ready head with an M tier; anything else = null (stand-in) */
export function headAssetOf(h: Head3dInput | null | undefined, memberColor?: string | null, robeStyle?: string | null): HeadAsset | null {
  if (!h || h.state !== 'ready' || !h.urls?.m) return null;
  return { m: h.urls.m, s: h.urls.s ?? null, fit: cleanFit(h.fit), version: h.version ?? null, colours: h.colours ?? null, mc: mcOf(memberColor, robeStyle) };
}

/** registers the fit for every tier file of the head (loadHead reads it by url); call BEFORE the head is loaded */
export function registerHeadAsset(a: HeadAsset): void {
  registerHeadFit(a.m, a.fit);
  if (a.s) registerHeadFit(a.s, a.fit);
}
