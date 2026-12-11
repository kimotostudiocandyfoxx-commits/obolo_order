'use client';

import { halfOpenFor, halfSkew, isActiveMember } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import type { HalfView } from '@/lib/api/types';
import { useAuth } from '@/lib/auth';

/** tell the clock and the gem to read the arc again (a magic learned, {bati2} born) */
export const HALF_CHANGED = 'obolo:half';
export const halfChanged = () => window.dispatchEvent(new Event(HALF_CHANGED));

/** read it again this often while open (the server keeps the clock; this only follows it) */
const REREAD_MS = 5 * 60_000;

/**
 * 半月編 (H6): the member's place in the arc (GET /me/half) and the server's clock offset — null until read, and for
 * anyone not an Obolo Order (the arc is theirs only). Read again on HALF_CHANGED and every few minutes.
 */
export function useHalf(): { half: HalfView | null; skew: number } {
  const { status, me } = useAuth();
  // client 2026-12-11: hidden for the members until the 半月編 is finished (testers see it; shared/chapters halfOpenFor)
  const member = status === 'authed' && isActiveMember(me) && halfOpenFor(me, process.env.NEXT_PUBLIC_HALF_OPEN);
  const [state, setState] = useState<{ half: HalfView | null; skew: number }>({ half: null, skew: 0 });
  useEffect(() => {
    if (!member) {
      setState({ half: null, skew: 0 });
      return;
    }
    let off = false;
    const load = () =>
      getApi()
        .half()
        .then((h) => !off && setState({ half: h, skew: halfSkew(h) }))
        .catch(() => undefined);
    void load();
    const t = setInterval(load, REREAD_MS);
    window.addEventListener(HALF_CHANGED, load);
    return () => {
      off = true;
      clearInterval(t);
      window.removeEventListener(HALF_CHANGED, load);
    };
  }, [member]);
  return state;
}
