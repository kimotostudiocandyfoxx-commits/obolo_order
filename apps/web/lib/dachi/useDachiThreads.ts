'use client';

import type { DachiThreadView } from '@obolo/shared';
import { useCallback, useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { kimorinName, kimorinStarOfMe } from '@/lib/story/kimorinStar';

/** the faces of the story characters' threads */
export const CHARACTER_AVATAR: Record<string, string> = { kimorin: '/story/avatars/kimorin.webp', mikie: '/onboarding/mikie.webp', misako: '/onboarding/misako.webp' };

/** one row of the atelier's conversation list (components/atelier/threads.ts ThreadInfo, kept structurally the same) */
export type DachiThreadInfo = { id: string; name: string; avatar?: string; unread?: number; /** R9: the full figure */ stand?: string; recent?: number; lastAt?: string | null; /** client 2026-12-12 (AC art, step 3): their AC persona once made (the AC home stands it) */ acPersona?: import('@/lib/acHome/personas').AcPersona | null };

const POLL_MS = 30_000;

/**
 * The ダチ threads for the atelier's left drawer (M-R212; client 2026-11-24: KIMORIN⭐︎ always, from the start): from D04-S005c (day 3) {inviter} — or MIKIE⭐︎DRILL when there
 * is no inviter — and KIMORIN⭐︎, then any other dachi. Empty before (the server returns none until then). Checked again
 * every 30 s while the page is visible, so KIMORIN⭐︎'s lines show up during the wait.
 */
export function useDachiThreads() {
  const { me } = useAuth();
  const [list, setList] = useState<DachiThreadView[]>([]);
  // client 2026-11-24: KIMORIN⭐︎ is everyone's ダチ — asked for from the start (the server lists KIMORIN before D04-S005c)
  const on = !!me;

  const reload = useCallback(async () => {
    if (!on) return setList([]);
    try {
      setList(await getApi().dachiThreads());
    } catch {
      /* keep what we have */
    }
  }, [on]);

  useEffect(() => {
    void reload();
    if (!on) return;
    const t = setInterval(() => document.visibilityState === 'visible' && void reload(), POLL_MS);
    const vis = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [reload, on]);

  // KIMORIN⭐︎ always (even when the server's list is empty or could not be read)
  // M-R351: his thread reads 「KIMORIN」 until day 6's caption, 「KIMORIN⭐︎」 from it
  const kimorin = kimorinName(kimorinStarOfMe(me));
  const named = list.map((t) => (t.kind === 'kimorin' ? { ...t, name: kimorin } : t));
  const all: DachiThreadView[] = on && !named.some((t) => t.id === 'kimorin') ? [...named, { id: 'kimorin', kind: 'kimorin', name: kimorin, pic: null, unread: false, lastAt: null }] : named;
  const threads: DachiThreadInfo[] = all.map((t) => ({ id: t.id, name: t.name, avatar: t.pic ?? CHARACTER_AVATAR[t.kind], unread: t.unread ? 1 : 0, stand: t.talk?.stand, recent: t.recent ?? 0, lastAt: t.lastAt, acPersona: t.acPersona ?? null }));
  /** a thread was opened and heard: its dot goes */
  const markRead = useCallback((id: string) => setList((l) => l.map((t) => (t.id === id ? { ...t, unread: false } : t))), []);
  return { threads, list: all, reload, markRead };
}
