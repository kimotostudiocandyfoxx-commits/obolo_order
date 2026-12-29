import { lookOf, standInFor, type Look, type LookInput } from '@/lib/profile/look';
import { headAssetOf, type Head3dInput, type HeadAsset } from '@/lib/user/head3d';
import { isMemberColorId, memberColorOf, type MemberColorId } from '@/lib/planet/memberColor';
import { defaultSpecOf, dpToken } from '@/lib/profile/defaultFigure';
import { avatarSpecKey, avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import { isRobeStyle, DEFAULT_ROBE_STYLE, type RobeStyle } from '@/lib/memberColor/robeRecolour';

/**
 * THE ONE LOOK OF A MEMBER (stage 5D). The plaza's hero and friends, the flat chat's two figures, the hand-over between them, /friends, /me and /chat all ask this one function, so a member is the
 * same person on every screen and nothing flips when the scene changes (owner, 5A video: the hero did not show the profile, and tapping a friend changed their and my figure; the robe was red
 * for a moment). Input = the shape every core DTO shares (GET /v1/me/profile, GET /v1/users/:id/profile, the Moon ring, chat members). Pure; tested in memberLook.test.ts.
 *
 * What a member looks like, in order of what exists (the fallback is the same on every screen):
 *   tier 'head3d'  : a ready generated 3D head (plaza) + the generated 2D figure when there is one (flat chat) = the same face in both; ears / glasses are painted in, no overlay.
 *   tier 'standin' : no 3D head yet (a 2D figure alone does not count in the SCENE: the plaza could not draw it, so the chat would flip) = the paired stand-in (3D kit head + its chibi,
 *                    lib/moon3d/friendSource.ts) in the MEMBER COLOUR + robe style, with the saved ears / round sunglasses drawn over the chibi. `figureUrl` (the profile-level 2D figure, for /me and lists) is
 *                    still returned; `sceneFigureUrl` is what the plaza / chat draw.
 * The colour is NEVER the art's own red: a member whose colour is unknown to the core (legacy row) gets the deterministic colour of their id (memberColorOf), the same everywhere. A member we
 * know nothing about yet (no data at all) is `pending`: draw nothing (or a quiet silhouette) until the data is here, then fade in.
 */
export type MemberLook = Look & {
  /** false = nothing is known yet (the profile / ring has not answered): hold the figure hidden, never draw a default */
  known: boolean;
  userId: string;
  color: MemberColorId;
  style: RobeStyle;
  tier: 'animal3d' | 'head3d' | 'standin';
  /** the one avatar spec of an animal profile (tier 'animal3d'); null for the legacy mask / face / fullmask avatars (they stay on 'head3d' / 'standin') */
  spec: AvatarSpec | null;
  /** a ready generated 3D head for the plaza (fit not registered here: lib/core/coreHeads.ts registers it before the world loads it) */
  head: HeadAsset | null;
  /** the profile-level generated 2D figure (any screen that is not the plaza + chat scene may draw it); null = none */
  profileFigureUrl: string | null;
  /** the stand-in chibi of the flat scene (when `figureUrl` is null) */
  chibi: string;
  /** a stable signature of what is drawn; the plaza and the chat print the same one (data-look-*) and the e2e compares them */
  key: string;
};

export type MemberLookInput = LookInput & { head3d?: Head3dInput | null; robeFigureUrl?: string | null; /** the fitting room's robe pattern id (optional; absent = the default pattern) */ robePattern?: string | null };

/** nothing known yet: hidden, never a default colour */
export function pendingLook(userId: string, mine = false): MemberLook {
  return { known: false, userId, mc: null, acc: null, figureUrl: null, color: memberColorOf(userId), style: DEFAULT_ROBE_STYLE, tier: 'standin', spec: null, head: null, profileFigureUrl: null, chibi: standInFor(userId, mine), key: 'pending' };
}

export function memberLookOf(userId: string, p: MemberLookInput | null | undefined, mine = false): MemberLook {
  if (!p) return pendingLook(userId, mine);
  const color: MemberColorId = isMemberColorId(p.memberColor) ? p.memberColor : memberColorOf(userId);
  const style: RobeStyle = isRobeStyle(p.robeStyle) ? p.robeStyle : DEFAULT_ROBE_STYLE;
  // lookOf decides the face-avatar rules (ears / glasses only on a face avatar, painted in when a figure exists); we feed it the resolved colour so a legacy row is never uncoloured
  const base = lookOf({ ...p, memberColor: color, robeStyle: style });
  // a default animal profile (Phase D) = tier 'animal3d': ONE spec for the 3D animal everywhere (plaza, chat stage, Jupiter, Mercury, thumbnails). The painted 2D token stays only as the legacy fallback picture.
  const dp = defaultSpecOf(p, userId);
  if (dp) {
    const tok = dpToken(dp);
    const spec = avatarSpecOf({ animal: dp.animal, colour: dp.colour, look: dp.look, robe: p.robePattern ?? p.avatarRobe });
    return { known: true, userId, mc: { color, style }, acc: null, figureUrl: tok, color, style, tier: 'animal3d', spec, head: null, profileFigureUrl: tok, chibi: standInFor(userId, mine), key: [color, style, 'animal', spec ? avatarSpecKey(spec) : [dp.animal, dp.look].join('|')].join('|') };
  }
  const head = headAssetOf(p.head3d, color, style);
  const profileFigureUrl = base.figureUrl ?? null;
  const sceneFigure = head && profileFigureUrl ? profileFigureUrl : null;
  const face = p.avatar?.kind === 'face';
  // with a scene figure the ears / glasses are in the picture; without one the stand-in wears them as an overlay (what the profile flow's preview draws)
  const acc = sceneFigure ? null : lookOf({ ...p, memberColor: color, robeStyle: style, figureUrl: null }).acc;
  const chibi = standInFor(userId, mine);
  const key = [color, style, face ? p.earsId ?? '' : '', face ? p.glassesId ?? '' : '', head ? 'head3d' : 'standin', sceneFigure ? 'fig' : chibi].join('|');
  return { known: true, userId, mc: { color, style }, acc, figureUrl: sceneFigure, color, style, tier: head ? 'head3d' : 'standin', spec: null, head, profileFigureUrl, chibi, key };
}

/** the MemberLook of the signed-in member from their own profile (the hero) */
export const myLookOf = (userId: string, p: MemberLookInput | null | undefined): MemberLook => memberLookOf(userId, p, true);
