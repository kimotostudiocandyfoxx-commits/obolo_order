'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BluenaButton } from '@/components/moon/Bluena';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { coreActive, coreDevUser } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { openBluena } from '@/lib/bluena/api';
import { DOCK_LEFT, DOCK_SIZE, DOCK_TOP, LOCAL_ENTRY_SELECTOR, dockOnPath } from '@/lib/bluena/dock';

/**
 * The shared Bluena entry of the new world (owner 2026-12-29: "tap the Bluena icon ANY time"). ONE small round icon (the moonstone orb in its cloud; no text, no emoji) at the
 * top left under the back button row, on every main screen of the new world (lib/bluena/dock.ts), mounted once in the root layout. A tap opens the Bluena shelf
 * (the same sheet as everywhere: components/moon/Bluena.tsx, `shared`: it answers the 'openBluena' event only when no screen carries its own shelf).
 * A screen that has its own tappable Bluena (chat composer, planet-room pouch, plaza corner button) is left alone: the icon steps aside, never two.
 */
export function BluenaDock() {
  const path = usePathname();
  const [on, setOn] = useState(false);
  const [local, setLocal] = useState(false);
  useEffect(() => { setOn(coreActive() && (!!coreSession.get() || !!coreDevUser())); }, [path]);
  useEffect(() => {
    if (!on) return;
    const look = () => setLocal(!!document.querySelector(LOCAL_ENTRY_SELECTOR));
    look();
    const t = window.setInterval(look, 700);
    return () => window.clearInterval(t);
  }, [on, path]);
  if (!on || !dockOnPath(path)) return null;
  return (
    <>
      <BluenaButton shared hideButton />
      {!local && (
        <button type="button" data-bluena-dock aria-label="ブルーナ" onClick={(e) => { e.stopPropagation(); openBluena(); }}
          style={{ position: 'fixed', left: `max(${DOCK_LEFT}px, env(safe-area-inset-left))`, top: `calc(env(safe-area-inset-top, 0px) + ${DOCK_TOP}px)`, zIndex: 24, width: DOCK_SIZE, height: DOCK_SIZE, borderRadius: '50%', border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}>
          <BluenaMark size={DOCK_SIZE} flat={false} />
        </button>
      )}
    </>
  );
}
