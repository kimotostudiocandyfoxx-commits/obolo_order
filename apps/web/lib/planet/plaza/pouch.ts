import { keepWorkToBluena } from '@/lib/bluena/keep';
import { keepToInbox } from '@/lib/interior/store';
import { syncKept } from '@/lib/sky/kept';

/** keep a work in Bluena, from outside or inside, on any planet: the real Bluena when the core is on, the pouch's count either way. Each work counts once; no undo. Returns the pouch count */
export function keepInPouch(workId: string, now = Date.now()): number { keepToInbox(workId, now); void keepWorkToBluena(workId); return syncKept('work', [workId]); }
export const pouchCount = (): number => syncKept('work', []);
