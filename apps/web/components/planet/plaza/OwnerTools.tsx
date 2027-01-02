'use client';

import { useEffect, type CSSProperties } from 'react';
import { Glyph, type GlyphK } from '@/components/interior/ui';
import { playSe } from '@/lib/brushui/sound';
import { UNDO_MS, type MyPlace } from '@/lib/planet/plaza/myPlace';

/**
 * What the OWNER may do with one of their own works inside their マイ〜: earlier / later in the order, pin, 月へもどす. Icons only, shown while that work is open. A planet that has its own gesture for these (My Tree lifts the work) calls the MyPlace directly and leaves this out.
 * `look` = the planet's own button colours.
 */
export function OwnerTools<W>({ place, id, onMoon, look }: { place: MyPlace<W>; id: string; /** the work has left: close it */ onMoon?: () => void; look?: CSSProperties }) {
  const b = (k: GlyphK, label: string, testid: string, act: () => boolean, pressed?: boolean) => (
    <button key={k} data-ui aria-label={label} aria-pressed={pressed} data-testid={testid} onPointerDown={(e) => e.stopPropagation()} onClick={() => playSe(act() ? 'confirm' : 'cancel')} style={{ width: 48, height: 48, padding: 0, borderRadius: 99, display: 'grid', placeItems: 'center', background: '#fff6de', border: '2px solid #6b4a2e33', pointerEvents: 'auto', ...look, ...(pressed ? { borderColor: '#d9a94b' } : {}) }}><Glyph k={k} size={24} /></button>
  );
  const pinned = place.isPinned(id);
  return (
    <div data-ui data-testid="owner-tools" style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
      {b('left', 'まえへ', 'own-earlier', () => place.step(id, -1))}
      {b('pin', pinned ? 'ピンをはずす' : 'ピンでとめる', 'own-pin', () => place.togglePin(id), pinned)}
      {b('moon', '月へもどす', 'own-moon', () => { const ok = place.toMoon(id); if (ok) onMoon?.(); return ok; })}
      {b('right', 'うしろへ', 'own-later', () => place.step(id, 1))}
    </div>
  );
}

/** the one undo after 月へもどす: an icon with a ring that runs out in 4 s (as in My Tree). Mount it with a new `key` for each use; `onGone` = time is up or it was used */
export function MoonUndo<W>({ place, onGone, look }: { place: MyPlace<W>; onGone: () => void; look?: CSSProperties }) {
  useEffect(() => { const t = window.setTimeout(onGone, UNDO_MS); return () => window.clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button data-ui aria-label="もどす" data-testid="own-undo" onPointerDown={(e) => e.stopPropagation()} onClick={() => { place.undo(); playSe('cancel'); onGone(); }} style={{ position: 'relative', width: 52, height: 52, padding: 0, borderRadius: 99, display: 'grid', placeItems: 'center', background: '#fff6de', border: '2px solid #6b4a2e33', pointerEvents: 'auto', ...look }}>
      <style>{'@keyframes pz-undo{from{stroke-dashoffset:0}to{stroke-dashoffset:126}}'}</style>
      <Glyph k="undo" size={26} />
      <svg width="52" height="52" viewBox="0 0 52 52" style={{ position: 'absolute', inset: -2, transform: 'rotate(-90deg)' }} aria-hidden><circle cx="26" cy="26" r="20" fill="none" stroke="#d9a94b" strokeWidth="3" strokeDasharray="126" style={{ animation: `pz-undo ${UNDO_MS}ms linear both` }} /></svg>
    </button>
  );
}
