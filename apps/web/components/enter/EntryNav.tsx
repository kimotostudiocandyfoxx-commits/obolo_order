'use client';

import { useState } from 'react';
import { NAV_ITEMS, NAV_LABEL, type NavItem } from '@/lib/core/entry';
import { CREAM, FONT, INK } from '@/components/moon/art';

/**
 * The front door's navigation (stage 5A): one small round button at the top right of the plaza; it opens a short vertical list (ひろば / ダチ / チャット / ブルーナ / プロフィール).
 * Hidden unless the plaza is the plain view (not in a chat, not seated at the dome). Words only, brush-cream plates, 48 px targets, no emoji.
 * `badge` = the unread total (a small dot on the menu button and on チャット, never a number).
 */
export function EntryNav({ visible, current = 'plaza', badge = false, onGo }: { visible: boolean; current?: NavItem; badge?: boolean; onGo: (i: NavItem) => void }) {
  const [open, setOpen] = useState(false);
  if (!visible) return null;
  const go = (i: NavItem) => { setOpen(false); onGo(i); };
  return (
    <nav data-entry-nav aria-label="メニュー" style={{ position: 'fixed', top: 'max(12px, env(safe-area-inset-top))', right: 12, zIndex: 25, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, fontFamily: FONT }}>
      <button type="button" data-nav-toggle aria-expanded={open} aria-label={open ? 'メニューを とじる' : 'メニュー'} onClick={() => setOpen((o) => !o)}
        style={{ position: 'relative', width: 48, height: 48, borderRadius: 24, border: `2px solid ${INK}66`, background: `${CREAM}ee`, boxShadow: `0 2px 0 ${INK}33`, display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M3 6h16M3 11h16M3 16h16" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /></svg>
        {badge && !open && <span data-nav-dot aria-hidden style={{ position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6, background: '#e0603c', border: `2px solid ${CREAM}` }} />}
      </button>
      {open && (
        <div role="menu" data-nav-list style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch', minWidth: 156 }}>
          {NAV_ITEMS.map((i) => (
            <button key={i} type="button" role="menuitem" data-nav={i} aria-current={i === current ? 'page' : undefined} onClick={() => go(i)}
              style={{ position: 'relative', minHeight: 48, padding: '0 18px', borderRadius: 24, border: `2px solid ${INK}${i === current ? 'aa' : '55'}`, background: i === current ? '#ffe9a8' : `${CREAM}f2`, boxShadow: `0 2px 0 ${INK}33`, color: INK, fontFamily: FONT, fontWeight: 900, fontSize: 17, cursor: 'pointer', textAlign: 'left' }}>
              {NAV_LABEL[i]}
              {i === 'chat' && badge && <span aria-hidden style={{ position: 'absolute', right: 12, top: 17, width: 12, height: 12, borderRadius: 6, background: '#e0603c' }} />}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}
