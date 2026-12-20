'use client';

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { coreActive } from '@/lib/core/flag';

/**
 * Holds the lab back until the core's plazas are in (the scenes read plazas synchronously), when the core flag is on (lib/core/flag.ts:
 * NEXT_PUBLIC_CORE_URL + ?core=1). With the flag off this is a plain fragment: no state, no effect, no request, no import of the adapter.
 * If the core cannot be reached the mock is put back and the lab opens as it always did, with a small note.
 */
const never = () => () => {};
export function CoreGate({ children }: { children: ReactNode }) {
  // the server (and the first client render, which must match it) always shows the children; the flag is read right after hydration
  const on = useSyncExternalStore(never, () => coreActive(), () => false);
  return on ? <CoreGateOn>{children}</CoreGateOn> : <>{children}</>;
}

type S = 'loading' | 'ready' | 'off';
function CoreGateOn({ children }: { children: ReactNode }) {
  const [s, setS] = useState<S>('loading');
  useEffect(() => {
    let live = true;
    // the adapter is loaded only now (a flag-off page never downloads it)
    import('@/lib/core/install')
      .then(async (m) => {
        try {
          await m.installCore().ready;
          if (live) setS('ready');
        } catch (e) {
          m.uninstallCore();
          console.warn('core: not reachable, the lab shows its own data', e);
          if (live) setS('off');
        }
      })
      .catch(() => live && setS('off'));
    return () => {
      live = false;
    };
  }, []);
  if (s === 'loading') return null;
  return (
    <>
      {children}
      <div data-core-label={s} style={{ position: 'fixed', left: 6, bottom: 6, zIndex: 90, fontSize: 10, padding: '1px 7px', borderRadius: 99, background: 'rgba(255,250,240,.82)', color: '#6b4a2e', pointerEvents: 'none', fontFamily: 'system-ui, sans-serif' }}>
        {s === 'ready' ? 'コア' : 'コア つながらない'}
      </div>
    </>
  );
}
