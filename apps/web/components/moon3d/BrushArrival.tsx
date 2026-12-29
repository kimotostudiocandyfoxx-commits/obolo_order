'use client';

import { useLayoutEffect } from 'react';
import { atRocketPace } from '@/lib/moon3d/rocketSpeed';
import { arrivalTake, DEFAULT_PALETTE, UNCOVER_S } from '@/lib/moon3d/brushCover';
import { getBrushCover } from './brushCover';

/**
 * The ARRIVAL half of the planet jump (owner 12/22): put on a planet's start page. When the Moon plaza handed over (it wrote the `moon.brushArrive` flag for this planet and navigated here client-side), the full-screen
 * brush cover is still up (it lives on globalThis, outside React) and the new page is rendering under it; this component keeps it up until the page has had a moment to draw, then the SAME brush strokes sweep away
 * (UNCOVER_S). On a hard load (no cover alive) the cover is recreated fully painted before the first paint (useLayoutEffect), so there is no flash of the bare page. Without the flag it does nothing at all.
 * Never blocks: a failed WebGL context or any error just leaves the page as it is. Reduced motion: a plain cross-fade.
 */
let lastTaken: { planet: string; flag: NonNullable<ReturnType<typeof arrivalTake>>; at: number } | null = null; // (React's dev double-mount runs the effect twice: the second run reuses the flag the first one took)
export function BrushArrival({ planet }: { planet: string }) {
  useLayoutEffect(() => {
    let flag: ReturnType<typeof arrivalTake> = null;
    try { flag = arrivalTake(window.sessionStorage, planet); } catch { return; }
    if (flag) lastTaken = { planet, flag, at: performance.now() };
    else if (lastTaken && lastTaken.planet === planet && performance.now() - lastTaken.at < 3000) flag = lastTaken.flag;
    if (!flag) return;
    let reduced = false; try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* no matchMedia */ }
    const b = getBrushCover({ reduced });
    if (!b) return;
    b.setPalette(flag.palette.length >= 5 ? flag.palette : DEFAULT_PALETTE);
    b.set(1); // fully painted before anything of this page can show
    let gone = false, t = 0;
    const t0 = performance.now();
    // hold until the page has drawn something (a canvas, or 5 s at most; at least 0.9 s of the painting is seen as the arrival), then uncover
    const ready = () => { const waited = performance.now() - t0; return waited > atRocketPace(900) && (document.querySelector('canvas:not([aria-hidden])') != null || waited > 5000); };
    const poll = () => { if (gone) return; if (!ready()) { t = window.setTimeout(poll, 100); return; } void b.animate(1, 0, atRocketPace(UNCOVER_S * 1000)).then(() => { if (!gone) b.release(); }); };
    poll();
    return () => { gone = true; window.clearTimeout(t); };
  }, [planet]);
  return null;
}
