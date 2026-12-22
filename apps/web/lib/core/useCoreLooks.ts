'use client';

import { useEffect, useState } from 'react';
import { coreActive, coreDevUser } from './flag';
import { coreRequest } from './request';
import { coreSession, CORE_SESSION_CHANGED } from './session';
import type { CoreLook } from './chat/types';
import { lookOf, standInFor, type Look } from '@/lib/profile/look';

export type CoreFriendLook = { userId: string; name: string; figureId: string; look: Look };
export type CoreLooks = {
  state: 'off' | 'loading' | 'ready' | 'signedout' | 'error';
  /** the signed-in member's saved look (robe colour + style, ears, sunglasses) */
  me: Look | null;
  myName: string | null;
  /** the friends of the Moon ring, each with their look straight from the ring DTO (no second request per friend) */
  friends: CoreFriendLook[];
};
const OFF: CoreLooks = { state: 'off', me: null, myName: null, friends: [] };

type RingItem = CoreLook & { userId: string; displayName: string; memberColor: string | null };

/**
 * Loads the saved profile of the signed-in member and the look of their friends from the core (flag-gated: NEXT_PUBLIC_CORE_URL + ?core=1; off = nothing is requested).
 * Signed in = the core login token (lib/core/session.ts); the test environment's `?coreUser=` dev viewer also works (header only a CORE_ENV=test core honours).
 */
export function useCoreLooks(): CoreLooks {
  const [s, setS] = useState<CoreLooks>(OFF);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((n) => n + 1);
    window.addEventListener(CORE_SESSION_CHANGED, f);
    return () => window.removeEventListener(CORE_SESSION_CHANGED, f);
  }, []);
  useEffect(() => {
    if (!coreActive()) { setS(OFF); return; }
    const dev = coreSession.token() ? null : coreDevUser();
    if (!coreSession.token() && !dev) { setS({ ...OFF, state: 'signedout' }); return; }
    let live = true;
    setS((o) => ({ ...o, state: 'loading' }));
    const opt = dev ? { devUser: () => dev } : {};
    void Promise.all([
      coreRequest<{ displayName: string } & Parameters<typeof lookOf>[0]>('GET', '/v1/me/profile', undefined, opt),
      coreRequest<{ items: RingItem[] }>('GET', '/v1/me/moon/friends?limit=30', undefined, opt),
    ]).then(([p, r]) => {
      if (!live) return;
      if (!p.ok) { setS({ ...OFF, state: p.error.status === 401 ? 'signedout' : 'error' }); return; }
      setS({
        state: 'ready',
        me: lookOf(p.value),
        myName: p.value.displayName,
        friends: r.ok ? r.value.items.map((f) => ({ userId: f.userId, name: f.displayName, figureId: standInFor(f.userId), look: lookOf(f) })) : [],
      });
    });
    return () => { live = false; };
  }, [tick]);
  return s;
}
