'use client';

import { useEffect, useRef, useState } from 'react';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { BluenaShelf } from '@/components/bluena/BluenaShelf';
import { mockCollection, type CollectionSource } from '@/lib/moon3d/collectionModel';
import type { BluenaItem } from '@/lib/moon/moonMock';
import { useCoreShelf } from '@/lib/bluena/useCoreShelf';

/**
 * Bluena is carried at all times: ONE small button (the Bluena icon A: the moonstone orb on its cloud, no text) fixed in the same screen corner on the Moon (and in plazas).
 * One tap, or a tap on the Bluena cloud that follows Bati (the 3D plaza emits 'openBluena'), slides up the Bluena SHELF: the very same folders / rows / bundles as the
 * seated dome browser, compact (components/bluena/BluenaShelf.tsx; the old empty 4x2 grid is gone).
 * Without `onPick` it is the browse presentation (tap = look, a bundle opens); with `onPick` (a chat is open on the 2D Moon) it is the send presentation:
 * the chosen items go to the conversation one by one.
 */
export function BluenaButton({ onPick, insetBottom = 14, source, hideButton = false, shared = false }: { /** the shelf the follower pair (components/follower/PlanetFollowers.tsx) mounts on the planets: answers 'openBluena' only when no screen carries its own shelf */ shared?: boolean; /** hide the round cloud button (the shelf itself stays: Bati's Bluena / the 'openBluena' event still open it) */ hideButton?: boolean; onPick?: (it: BluenaItem) => void; insetBottom?: number; source?: CollectionSource }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (open) setSeen(true); }, [open]);
  const lib = useRef<CollectionSource>(source ?? mockCollection(5, undefined, true, typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('many') === '1'));
  // with the core on (?core=1) the shelf is the member's real one: loaded from the core and every edit is saved there (lib/bluena/useCoreShelf.ts); off = the mock, as before
  const core = useCoreShelf(open || seen);
  // touching Bluena in the 3D plaza (it follows Bati) emits 'openBluena'
  useEffect(() => {
    const w = window as unknown as { __bluenaShelves?: number };
    if (!shared) w.__bluenaShelves = (w.__bluenaShelves ?? 0) + 1; // a screen with its own shelf: the shared one stays closed
    const h = () => { if (!shared || !w.__bluenaShelves) setOpen(true); };
    window.addEventListener('openBluena', h);
    return () => { window.removeEventListener('openBluena', h); if (!shared) w.__bluenaShelves = Math.max(0, (w.__bluenaShelves ?? 1) - 1); };
  }, [shared]);
  return (
    <>
      {(open || seen) && <BluenaShelf
        mode={onPick ? 'send' : 'browse'} open={open} position="fixed" source={core.source ?? lib.current} onSourceChange={(l) => { lib.current = l; core.onSourceChange(l); }}
        onClose={() => setOpen(false)}
        onSend={(cards) => { for (const c of cards) onPick?.({ id: c.id, img: c.imageUrl ?? c.collage?.[0] ?? '' }); setOpen(false); }}
      />}
      {core.note && open && <div data-bluena-note role="status" style={{ position: 'fixed', left: '50%', top: 'calc(env(safe-area-inset-top, 0px) + 16px)', transform: 'translateX(-50%)', zIndex: 80, padding: '8px 16px', borderRadius: 18, background: 'rgba(255,248,236,0.96)', color: '#5a4636', fontSize: 14, boxShadow: '0 6px 18px rgba(80,50,30,0.18)' }}>{core.note}</div>}
      {!open && !hideButton && (
        <button data-bluena-button aria-label="ブルーナ" onClick={(e) => { e.stopPropagation(); setOpen(true); }} style={{ position: 'fixed', left: 14, bottom: insetBottom, zIndex: 61, width: 58, height: 58, borderRadius: '50%', border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}>
          <BluenaMark size={58} flat={false} />
        </button>
      )}
    </>
  );
}
