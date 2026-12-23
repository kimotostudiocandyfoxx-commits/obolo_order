import { isMemberColorId, MEMBER_COLORS } from '@/lib/planet/memberColor';
import { isRobeStyle, DEFAULT_ROBE_STYLE } from '@/lib/memberColor/robeRecolour';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import type { Acc } from '@/components/profile/Glasses';
import { isEarId } from './ears';
import { isGlassesId } from './glasses';
import { STAND_IN_FIGURE } from '@/components/profile/theme';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';

/**
 * How a saved profile is DRAWN on the stand-in chibi (until each member's own generated figure exists, stage 2): the robe recoloured in the member colour + robe style
 * (the same `McSpec` the `?mc=` preview used) and, for a face avatar, the ears and the round sunglasses as an overlay (exactly what the profile flow's preview draws).
 * Input is the shape shared by GET /v1/me/profile, GET /v1/users/:id/profile and the friend ring / chat members (all fields optional / nullable).
 */
export type LookInput = {
  memberColor?: string | null;
  robeStyle?: string | null;
  avatar?: { kind: string; id: string | null } | null;
  glassesId?: string | null;
  glassesWear?: string | null;
  earsId?: string | null;
  /** the member's own generated figure (stage 2B); absent / null = the stand-in chibi + overlay */
  figureUrl?: string | null;
};
export type LookAcc = Acc;
export type Look = { mc: McSpec | null; acc: LookAcc | null; /** the generated figure's url, or null (draw the stand-in + `acc`) */ figureUrl?: string | null };

const mixHex = (a: string, b: string, k: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** the lens tint of the sunglasses: the member colour a little in the dark blue (shared with the profile flow) */
export const lensOf = (c: string | null | undefined): string => (isMemberColorId(c) ? mixHex('#2a2350', MEMBER_COLORS[c].hex, 0.22) : '#2a2350');

export function lookOf(p: LookInput | null | undefined): Look {
  if (!p) return { mc: null, acc: null };
  const mc: McSpec | null = isMemberColorId(p.memberColor) ? { color: p.memberColor, style: isRobeStyle(p.robeStyle) ? p.robeStyle : DEFAULT_ROBE_STYLE } : null;
  const face = p.avatar?.kind === 'face';
  const ears = face && isEarId(p.earsId) ? p.earsId : null;
  const glasses = face && isGlassesId(p.glassesId) ? p.glassesId : null;
  const acc: LookAcc | null = ears || glasses ? { glasses, wear: p.glassesWear === 'forehead' ? 'forehead' : 'eyes', ears, lens: lensOf(p.memberColor) } : null;
  const figureUrl = face && typeof p.figureUrl === 'string' && p.figureUrl ? p.figureUrl : null;
  // with a generated figure the glasses and ears are painted into it: no overlay
  return figureUrl ? { mc, acc: null, figureUrl } : { mc, acc };
}

/** a stable stand-in chibi (one of the fictional sheets) for a core user id, so a friend always gets the same body */
export function standInFor(userId: string, mine = false): string {
  if (mine) return STAND_IN_FIGURE;
  let h = 2166136261;
  for (let i = 0; i < userId.length; i++) h = Math.imul(h ^ userId.charCodeAt(i), 16777619);
  const pool = FRIEND_IDS.filter((x) => x !== STAND_IN_FIGURE);
  return pool[(h >>> 0) % pool.length];
}
