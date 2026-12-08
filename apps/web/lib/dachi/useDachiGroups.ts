'use client';

import type { DachiGroupView } from '@obolo/shared';
import { useCallback, useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const POLL_MS = 30_000;
/** fired after a group was made, changed or left (every list reloads) */
export const GROUPS_CHANGED = 'obolo:groups-changed';
export const groupsChanged = () => window.dispatchEvent(new CustomEvent(GROUPS_CHANGED));

/** client 2026-12-08: your group talks (the plaza's lanterns, the ≡ list), checked again every 30 s while visible */
export function useDachiGroups() {
  const { me } = useAuth();
  const [groups, setGroups] = useState<DachiGroupView[]>([]);
  const on = !!me;
  const reload = useCallback(async () => {
    if (!on) return setGroups([]);
    try {
      setGroups(await getApi().dachiGroups());
    } catch {
      /* keep what we have (an older server: none) */
    }
  }, [on]);
  useEffect(() => {
    void reload();
    if (!on) return;
    const t = setInterval(() => document.visibilityState === 'visible' && void reload(), POLL_MS);
    const again = () => void reload();
    window.addEventListener(GROUPS_CHANGED, again);
    return () => {
      clearInterval(t);
      window.removeEventListener(GROUPS_CHANGED, again);
    };
  }, [reload, on]);
  /** a group was opened and heard: its count goes */
  const markRead = useCallback((id: string) => setGroups((l) => l.map((g) => (g.id === id ? { ...g, unread: 0 } : g))), []);
  return { groups, reload, markRead };
}
