'use client';

import { useEffect, useState } from 'react';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { bluenaLookFrom, type BluenaLook } from '@/lib/moon3d/bluena';
import { BLUENA_ITEMS, type BluenaItem } from '@/lib/moon/moonMock';
import { CREAM, INK } from './art';

/**
 * Bluena is carried at all times: ONE small button (the Bluena icon, no text) fixed in the same screen corner on the Moon, inside chat
 * threads, and (a hook, not wired yet) in the plazas. One tap opens the panel with the user's own items (first version: own items only,
 * no friends-only / for-sale handling). `onPick` is given while a chat is open: choosing an item then puts it into the conversation.
 * HOOK: plazas can mount <BluenaButton /> unchanged (position: fixed, bottom-left).
 */
export function BluenaButton({ onPick, items = BLUENA_ITEMS, insetBottom = 14 }: { onPick?: (it: BluenaItem) => void; items?: BluenaItem[]; insetBottom?: number }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<BluenaItem | null>(null);
  // ?bluena=old|new (default new): the new moonstone-and-crescent mark (Bluena icon A) or the old starry globe
  const [bluLook, setBluLook] = useState<BluenaLook>('new');
  // touching Bluena in the 3D plaza (it follows Bati) emits 'openBluena': open the panel (the history UI comes later)
  useEffect(() => { const h = () => { setLook(null); setOpen(true); }; window.addEventListener('openBluena', h); return () => window.removeEventListener('openBluena', h); }, []);
  useEffect(() => { try { setBluLook(bluenaLookFrom(new URLSearchParams(window.location.search).get('bluena'))); } catch { /* keep new */ } }, []);
  return (
    <>
      {open && (
        <div data-bluena-panel onClick={(e) => e.stopPropagation()} style={{ position: 'fixed', left: 14, bottom: insetBottom + 72, zIndex: 60, width: 'min(340px, calc(100vw - 28px))', background: CREAM, borderRadius: 18, padding: 10, boxShadow: '0 3px 0 #d9c49a', border: `2px solid ${INK}33`, boxSizing: 'border-box' }}>
          {look && !onPick ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={look.img} alt="" onClick={() => setLook(null)} style={{ width: '100%', borderRadius: 12, display: 'block' }} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {items.map((it) => (
                <button key={it.id} data-bluena-item={it.id} aria-label="えらぶ" onClick={() => { if (onPick) { onPick(it); setOpen(false); } else setLook(it); }} style={{ border: 'none', padding: 0, borderRadius: 10, overflow: 'hidden', aspectRatio: '1', background: '#f3e4c2', cursor: 'pointer' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.img} alt="" draggable={false} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <button data-bluena-button aria-label="ブルーナ" onClick={(e) => { e.stopPropagation(); setLook(null); setOpen((v) => !v); }} style={{ position: 'fixed', left: 14, bottom: insetBottom, zIndex: 61, width: 58, height: 58, borderRadius: '50%', border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}>
        {bluLook === 'new' ? <BluenaMark size={58} /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/ui/bluena/orb-closed.webp" alt="" draggable={false} style={{ width: '100%', height: '100%', display: 'block' }} />
        )}
      </button>
    </>
  );
}
