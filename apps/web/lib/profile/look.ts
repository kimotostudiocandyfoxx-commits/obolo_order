import { isMemberColorId, MEMBER_COLORS } from '@/lib/planet/memberColor';
import { isRobeStyle, DEFAULT_ROBE_STYLE } from '@/lib/memberColor/robeRecolour';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import type { Acc } from '@/components/profile/Glasses';
import { isEarId } from './ears';
import { isGlassesId } from './glasses';
import { realStandInChibi } from '@/lib/moon3d/friendSource';
import { defaultSpecOf, dpToken } from './defaultFigure';
import { hpToken, humanRenderOf } from './human/spec';
import type { MemberColorId } from '@/lib/planet/memberColor';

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
  /** Phase D: the look of a default animal profile ('soft' | 'normal' | 'bold'; absent = ふつう) */
  avatarLook?: string | null;
  /** the human maker's parts (avatar.kind 'human'); absent on an older core */
  humanSpec?: unknown;
  /** the member's own generated figure (stage 2B); absent / null = the stand-in chibi + overlay */
  figureUrl?: string | null;
};
export type LookAcc = Acc;
export type Look = {
  mc: McSpec | null; acc: LookAcc | null; /** the generated figure's url, or null (draw the stand-in + `acc`) */ figureUrl?: string | null;
  /** stage 5D (lib/core/memberLook.ts): false = the look is not known yet, draw nothing; absent = known (every older caller) */
  known?: boolean;
  /** stage 5D: the stable signature of what is drawn (printed as data-look-* by the plaza and the chat) */
  key?: string;
};
/** the signature of a look for the data-look-* attributes (a Look from lookOf() has none of its own: derived from what it draws) */
export const lookKeyOf = (l: Look): string => l.key ?? [l.mc?.color ?? '', l.mc?.style ?? '', l.acc?.ears ?? '', l.acc?.glasses ?? '', l.figureUrl ? (l.figureUrl.startsWith('dp:') || l.figureUrl.startsWith('hp:') ? l.figureUrl : 'fig') : ''].join('|');
/** a slot of a chat's `looks` that exists but is still loading */
export const lookPending = (looks: { me?: Look | null; friend?: Look | null } | undefined, slot: 'me' | 'friend'): boolean => looks?.[slot]?.known === false;

const mixHex = (a: string, b: string, k: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** the lens tint of the sunglasses: the member colour a little in the dark blue (shared with the profile flow) */
export const lensOf = (c: string | null | undefined): string => (isMemberColorId(c) ? mixHex('#2a2350', MEMBER_COLORS[c].hex, 0.22) : '#2a2350');

export function lookOf(p: LookInput | null | undefined): Look {
  if (!p) return { mc: null, acc: null };
  // a default animal profile (Phase D): the animal in the member colour and look, drawn as the `dp:` figure (composed once per device, lib/profile/defaultFigureClient.ts). `mc` is still the member colour (the plaza's 3D stand-in uses it); the 2D figures (Figure, FlatFigure) never recolour a `dp:` picture again
  // a human (the human maker): the person in the member colour and look as the `hp:` figure; a spec the web does not know (older core / newer version) draws the stand-in instead
  const hp = humanRenderOf(p, (isMemberColorId(p.memberColor) ? p.memberColor : 'sakura') as MemberColorId);
  if (hp) return { mc: isMemberColorId(p.memberColor) ? { color: p.memberColor, style: isRobeStyle(p.robeStyle) ? p.robeStyle : DEFAULT_ROBE_STYLE } : null, acc: null, figureUrl: hpToken(hp) };
  const dp = defaultSpecOf(p);
  if (dp) return { mc: isMemberColorId(p.memberColor) ? { color: p.memberColor, style: isRobeStyle(p.robeStyle) ? p.robeStyle : DEFAULT_ROBE_STYLE } : null, acc: null, figureUrl: dpToken(dp) };
  const mc: McSpec | null = isMemberColorId(p.memberColor) ? { color: p.memberColor, style: isRobeStyle(p.robeStyle) ? p.robeStyle : DEFAULT_ROBE_STYLE } : null;
  const face = p.avatar?.kind === 'face';
  const ears = face && isEarId(p.earsId) ? p.earsId : null;
  const glasses = face && isGlassesId(p.glassesId) ? p.glassesId : null;
  const acc: LookAcc | null = ears || glasses ? { glasses, wear: p.glassesWear === 'forehead' ? 'forehead' : 'eyes', ears, lens: lensOf(p.memberColor) } : null;
  const figureUrl = face && typeof p.figureUrl === 'string' && p.figureUrl ? p.figureUrl : null;
  // with a generated figure the glasses and ears are painted into it: no overlay
  return figureUrl ? { mc, acc: null, figureUrl } : { mc, acc };
}

/**
 * The stand-in chibi of a core user id: the chibi that goes with the 3D kit head the plaza draws for them (lib/moon3d/friendSource.ts realStandInChibi), so the same person is drawn in the plaza, the chat, the lists
 * and the profile flow, for the member themselves AND for friends (one rule: no ready 3D head = the paired stand-in everywhere). Stable per id. `mine` is kept for callers; it no longer changes the answer.
 */
export function standInFor(userId: string, mine = false): string {
  void mine;
  return realStandInChibi(userId);
}
