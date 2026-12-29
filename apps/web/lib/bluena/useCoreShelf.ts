'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CollectionSource } from '@/lib/moon3d/collectionModel';
import { fromShelf } from './shelfSync';
import { bluenaIsCore, bluenaStore, type BluenaFail } from './store';

/**
 * The browser's library when the core is on (?core=1): loaded from the core the first time the shelf is wanted, and every change the browser makes (its pure folder ops) is sent to the
 * core one after another (never two at once). A failed or out-of-date change reloads the shelf from the core, so what is drawn is always what the core holds. With the core off nothing
 * runs and `source` stays undefined (the shelf keeps its mock library, exactly as before).
 */
/** what the shelf shows while the core's answer is on its way: the two fixed rows, empty (never the mock's pretend works) */
const EMPTY = fromShelf({ made: [], collected: [], folders: [], listVersion: 1, bagFull: false, savedCount: 0 });
export function useCoreShelf(wanted: boolean): { source: CollectionSource | undefined; onSourceChange: (next: CollectionSource) => void; note: string | null } {
  const core = bluenaIsCore();
  const [lib, setLib] = useState<CollectionSource | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  const cur = useRef<CollectionSource | undefined>(undefined);
  cur.current = lib;
  const chain = useRef<Promise<void>>(Promise.resolve());
  const loaded = useRef(false);

  const reload = useCallback(async (why: BluenaFail | null) => {
    const r = await bluenaStore().load();
    if (r.ok) { setLib(r.value); if (why?.code === 'STALE_VERSION') setNote('さいしんにしました'); else if (why) setNote(null); }
  }, []);
  useEffect(() => {
    if (!core || !wanted || loaded.current) return;
    loaded.current = true;
    void reload(null);
  }, [core, wanted, reload]);
  // something was added behind the shelf's back (a keep in a planet room, a picture Bati made): when it is already loaded, load it again
  useEffect(() => { if (!core) return; const h = () => { if (loaded.current) void reload(null); }; window.addEventListener('bluenaChanged', h); return () => window.removeEventListener('bluenaChanged', h); }, [core, reload]);
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(null), 4000); return () => window.clearTimeout(t); }, [note]);

  const onSourceChange = useCallback((next: CollectionSource) => {
    if (!core) return;
    const prev = cur.current;
    cur.current = next;
    if (!prev) return;
    chain.current = chain.current.then(async () => {
      const r = await bluenaStore().commit(prev, next);
      if (r.ok) { if (r.value !== next) setLib(r.value); else cur.current = next; }
      else await reload(r.error);
    });
  }, [core, reload]);
  return { source: core ? (lib ?? EMPTY) : undefined, onSourceChange, note };
}
