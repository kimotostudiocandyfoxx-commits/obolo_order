import { coreActive, coreDevUser } from './flag';
import { coreRequest } from './request';
import { coreSession } from './session';
import { registerHeadAsset, type HeadAsset } from '@/lib/user/head3d';
import { memberLookOf, myLookOf, type MemberLook, type MemberLookInput } from './memberLook';
import type { MemberColorId } from '@/lib/planet/memberColor';
import { registerRobeVariant } from '@/lib/memberColor/robeVariants';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';

/** at most this many friends' own heads are asked for at once (the ring order = nearest first): each is one small file (S tier ~13 KB) before the friends' heads show */
export const MAX_FRIEND_HEADS = 12;
export type CoreHeads = {
  me: HeadAsset | null; friends: Record<string, HeadAsset>;
  /** every friend's robe colour + style by user id (friends without a head too; a friend whose colour the core does not know gets the deterministic colour of their id, never the art's red) */
  robes: Record<string, { color: MemberColorId; style: RobeStyle }>;
  /** stage 5D: my own resolved look (lib/core/memberLook.ts) when my profile answered; null = it did not (the caller must not draw a default colour) */
  meLook?: MemberLook | null;
};
const NONE: CoreHeads = { me: null, friends: {}, robes: {} };

/** the figure body is the default for core-driven plazas (a core head exists); ?body=fig forces it, ?body=moon keeps the Moon body; without core nothing changes */
export const useFigBody = (param: string | null, heads: Pick<CoreHeads, 'me' | 'friends'>): boolean => param === 'fig' || (param !== 'moon' && (heads.me != null || Object.keys(heads.friends).length > 0));

/**
 * The 3D heads of the signed-in member and of their Moon friends from the core (own profile + the friend ring, no request per friend), for the plaza.
 * Only with the core flag (?core=1 + NEXT_PUBLIC_CORE_URL); off, signed out, an error or a slow answer = nothing: the plaza keeps today's stand-in heads and never waits more
 * than `timeoutMs` for this. Every head found has its fit registered before it is returned.
 */
export async function loadCoreHeads(timeoutMs = 1500): Promise<CoreHeads> {
  const meId = ((): string | null => { try { return coreSession.get?.()?.userId ?? coreDevUser() ?? 'me'; } catch { return 'me'; } })() ?? 'me';
  if (!coreActive()) return NONE;
  const dev = coreSession.token() ? null : coreDevUser();
  if (!coreSession.token() && !dev) return NONE;
  const opt = dev ? { devUser: () => dev } : {};
  const work = Promise.all([
    coreRequest<MemberLookInput & { robeFigureUrl?: string | null }>('GET', '/v1/me/profile', undefined, opt),
    coreRequest<{ items: Array<MemberLookInput & { userId: string }> }>('GET', '/v1/me/moon/friends?limit=30', undefined, opt),
  ]).then(([p, r]): CoreHeads => {
    const meLook = p.ok ? myLookOf(meId, p.value) : null;
    const out: CoreHeads = { me: meLook?.head ?? null, friends: {}, robes: {}, meLook };
    // every ring friend has a robe entry (their saved colour, else the deterministic one): the plaza never draws the art's own red on a friend
    if (r.ok) for (const f of r.value.items) { const lk = memberLookOf(f.userId, f); if (lk.mc) out.robes[f.userId] = lk.mc; if (Object.keys(out.friends).length >= MAX_FRIEND_HEADS) continue; if (lk.head) out.friends[f.userId] = lk.head; }
    if (p.ok && p.value.robeFigureUrl && meLook?.mc) registerRobeVariant(p.value.figureUrl, meLook.mc.color, meLook.mc.style, p.value.robeFigureUrl);
    if (out.me) registerHeadAsset(out.me);
    for (const a of Object.values(out.friends)) registerHeadAsset(a);
    return out;
  }).catch(() => NONE);
  return Promise.race([work, new Promise<CoreHeads>((r) => setTimeout(() => r(NONE), timeoutMs))]);
}
