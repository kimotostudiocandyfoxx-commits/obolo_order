import { coreRequest } from './request';
import { coreSession } from './session';
import { coreDevUser } from './flag';
import { mcOf } from '@/lib/user/head3d';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';

export type Robe = { color: MemberColorId; style: RobeStyle };

/**
 * The signed-in member's own robe (member colour + style) from the saved profile, for the plaza hero when no generated 3D head exists yet (lib/core/coreHeads.ts only returns the colour together with a ready head).
 * Never throws; null = signed out / slow / core down (the hero keeps the default robe). A slow answer is dropped after `timeoutMs`.
 */
export async function loadMyRobe(timeoutMs = 1500): Promise<Robe | null> {
  const dev = coreSession.token() ? null : coreDevUser();
  if (!coreSession.token() && !dev) return null;
  const work = coreRequest<{ memberColor?: string | null; robeStyle?: string | null }>('GET', '/v1/me/profile', undefined, dev ? { devUser: () => dev } : {})
    .then((r) => (r.ok ? mcOf(r.value.memberColor, r.value.robeStyle) : null))
    .catch(() => null);
  return Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
}
