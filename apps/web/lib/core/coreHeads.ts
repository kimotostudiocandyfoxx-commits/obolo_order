import { coreActive, coreDevUser } from './flag';
import { coreRequest } from './request';
import { coreSession } from './session';
import { headAssetOf, mcOf, registerHeadAsset, type Head3dInput, type HeadAsset } from '@/lib/user/head3d';
import type { MemberColorId } from '@/lib/planet/memberColor';
import { registerRobeVariant } from '@/lib/memberColor/robeVariants';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';

/** at most this many friends' own heads are asked for at once (the ring order = nearest first): each is one small file (S tier ~13 KB) before the friends' heads show */
export const MAX_FRIEND_HEADS = 12;
export type CoreHeads = { me: HeadAsset | null; friends: Record<string, HeadAsset>; /** every friend's robe colour + style by user id (friends without a head too) */ robes: Record<string, { color: MemberColorId; style: RobeStyle }> };
const NONE: CoreHeads = { me: null, friends: {}, robes: {} };

/** the figure body is the default for core-driven plazas (a core head exists); ?body=fig forces it, ?body=moon keeps the Moon body; without core nothing changes */
export const useFigBody = (param: string | null, heads: Pick<CoreHeads, 'me' | 'friends'>): boolean => param === 'fig' || (param !== 'moon' && (heads.me != null || Object.keys(heads.friends).length > 0));

/**
 * The 3D heads of the signed-in member and of their Moon friends from the core (own profile + the friend ring, no request per friend), for the plaza.
 * Only with the core flag (?core=1 + NEXT_PUBLIC_CORE_URL); off, signed out, an error or a slow answer = nothing: the plaza keeps today's stand-in heads and never waits more
 * than `timeoutMs` for this. Every head found has its fit registered before it is returned.
 */
export async function loadCoreHeads(timeoutMs = 1500): Promise<CoreHeads> {
  if (!coreActive()) return NONE;
  const dev = coreSession.token() ? null : coreDevUser();
  if (!coreSession.token() && !dev) return NONE;
  const opt = dev ? { devUser: () => dev } : {};
  const work = Promise.all([
    coreRequest<{ head3d?: Head3dInput | null; memberColor?: string | null; robeStyle?: string | null; figureUrl?: string | null; robeFigureUrl?: string | null }>('GET', '/v1/me/profile', undefined, opt),
    coreRequest<{ items: Array<{ userId: string; head3d?: Head3dInput | null; memberColor?: string | null; robeStyle?: string | null }> }>('GET', '/v1/me/moon/friends?limit=30', undefined, opt),
  ]).then(([p, r]): CoreHeads => {
    const out: CoreHeads = { me: p.ok ? headAssetOf(p.value.head3d, p.value.memberColor, p.value.robeStyle) : null, friends: {}, robes: {} };
    if (r.ok) for (const f of r.value.items) { const rb = mcOf(f.memberColor, f.robeStyle); if (rb) out.robes[f.userId] = rb; if (Object.keys(out.friends).length >= MAX_FRIEND_HEADS) break; const a = headAssetOf(f.head3d, f.memberColor, f.robeStyle); if (a) out.friends[f.userId] = a; }
    if (p.ok && p.value.robeFigureUrl) { const mc = mcOf(p.value.memberColor, p.value.robeStyle); if (mc) registerRobeVariant(p.value.figureUrl, mc.color, mc.style, p.value.robeFigureUrl); }
    if (out.me) registerHeadAsset(out.me);
    for (const a of Object.values(out.friends)) registerHeadAsset(a);
    return out;
  }).catch(() => NONE);
  return Promise.race([work, new Promise<CoreHeads>((r) => setTimeout(() => r(NONE), timeoutMs))]);
}
