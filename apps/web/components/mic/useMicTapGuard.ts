'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { createTapGuard, type TapGuard } from '@/lib/mic/tapGuard';

/**
 * The mic's tap guard on a voice answer (lib/mic/tapGuard.ts): armed whenever the answer's panel changes size (the
 * heard words appear, grow to two lines, are fixed or cleared — its first measure, when it comes up, does not count),
 * whenever the visible screen changes (the phone's keyboard opening or closing, a rotation), and by the caller on a
 * touch of the words / 〔けす〕 (`arm`, e.g. from onPointerDownCapture / onPointerUpCapture around them).
 */
export function useMicTapGuard(...panels: RefObject<HTMLElement | null>[]): TapGuard {
  const guard = useMemo(() => createTapGuard(), []);
  const sizes = useRef(new Map<Element, string>());
  useEffect(() => {
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver((entries) => {
        for (const e of entries) {
          const r = e.contentRect;
          const size = `${Math.round(r.width)}x${Math.round(r.height)}`;
          const before = sizes.current.get(e.target);
          sizes.current.set(e.target, size);
          // the first measure is the panel coming up, not a change under the finger
          if (before !== undefined && before !== size) guard.arm();
        }
      });
      for (const p of panels) if (p.current) ro.observe(p.current);
    }
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const onView = () => guard.arm();
    vv?.addEventListener('resize', onView);
    window.addEventListener('resize', onView);
    return () => {
      ro?.disconnect();
      vv?.removeEventListener('resize', onView);
      window.removeEventListener('resize', onView);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guard]);
  return guard;
}
