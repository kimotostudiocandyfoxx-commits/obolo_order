import { useSyncExternalStore } from 'react';
import { keepWorkToBluena } from '@/lib/bluena/keep';
import { keepToInbox } from '@/lib/interior/store';
import { syncKept } from '@/lib/sky/kept';

const subs = new Set<() => void>();
/** keep a work in Bluena, from outside or inside, on any planet: the real Bluena when the core is on, the pouch's count either way. Each work counts once; no undo. Returns the pouch count */
export function keepInPouch(workId: string, now = Date.now()): number { keepToInbox(workId, now); void keepWorkToBluena(workId); const n = syncKept('work', [workId]); subs.forEach((f) => f()); return n; }
export const pouchCount = (): number => syncKept('work', []);
/** the number on the pouch, live: also after keeping in Showtime or inside a room */
export const usePouchCount = (): number => useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, pouchCount, () => 0);
