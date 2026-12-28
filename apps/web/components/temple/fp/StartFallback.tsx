'use client';

import { useMemo } from 'react';
import { ProfileFlow } from '@/components/profile/ProfileFlow';
import { createMockAdapter } from '@/lib/profile/adapter';
import { plate } from '../TempleUi';
import { INK } from '@/components/moon/art';

/**
 * The fallback of the start flow (no WebGL, a weak device, or ?flow=2d): the existing simple 2D profile creation (name, birth, animal, colour, confirm; the look is not asked, it is ふつう; the same screen for everyone) on its own page. When it is saved the flow counts as
 * started and the host goes on to the rocket (the 2D hall / the launch button of /temple). This thin layer is the ONLY place the start flow touches ProfileFlow, so the profile cleanup can change its props in one spot.
 */
export function StartFallback({ onDone, done }: { onDone: () => void; done: boolean }) {
  const adapter = useMemo(() => createMockAdapter({ delayMs: 250 }), []);
  if (done) return <div data-start-fallback-done style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#f4eefa', color: INK, fontWeight: 900, fontSize: 24 }}>つきに ついたよ</div>;
  return (
    <div data-start-fallback style={{ position: 'fixed', inset: 0, overflow: 'auto', background: '#1c1838' }}>
      <ProfileFlow adapter={adapter} onDone={onDone} />
      <button type="button" data-start-fallback-skip onClick={onDone} style={{ ...plate(), position: 'fixed', right: 12, top: 'max(12px, env(safe-area-inset-top))', zIndex: 50 }}>すすむ</button>
    </div>
  );
}
