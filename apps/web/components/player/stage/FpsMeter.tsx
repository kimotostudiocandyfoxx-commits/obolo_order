'use client';

/**
 * A hidden frame-rate meter (client 2026-12-08: 「旅の重くてカタカタする部分」), so real-device numbers can be read off an
 * iPad or a phone. Turn it on by adding `?fps=1` to the address (it stays on for the visit, across pages); `?fps=0`
 * turns it off. It shows the frames per second over the last second, the slowest frame, and each running show's
 * quality tier (0 = full picture; higher = fewer canvas pixels).
 */
import { useEffect, useRef, useState } from 'react';
import { activeQualities, TIERS } from '@/lib/player/adaptiveQuality';

const KEY = 'obolo.fps';

function wanted(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get('fps');
    if (q === '1') sessionStorage.setItem(KEY, '1');
    if (q === '0') sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function FpsMeter() {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setOn(wanted());
  }, []);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let n = 0;
    let t0 = performance.now();
    let last = t0;
    let worst = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const d = now - last;
      last = now;
      if (d < 500) worst = Math.max(worst, d);
      n++;
      if (now - t0 >= 1000) {
        const fps = Math.round((n * 1000) / (now - t0));
        const qs = activeQualities()
          .map((q) => `${q.key} T${q.tier}${q.tier ? `(${Math.round(TIERS[q.tier] * 100)}%)` : ''}`)
          .join(' · ');
        const el = box.current;
        if (el) {
          el.textContent = `${fps} fps · 最遅 ${Math.round(worst)}ms${qs ? ` · ${qs}` : ''}`;
          el.style.background = fps >= 50 ? 'rgba(0,120,60,.82)' : fps >= 35 ? 'rgba(150,110,0,.85)' : 'rgba(160,20,40,.85)';
        }
        n = 0;
        worst = 0;
        t0 = now;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  if (!on) return null;
  return (
    <div
      ref={box}
      aria-hidden
      data-testid="fps-meter"
      style={{
        position: 'fixed',
        left: 'max(6px, env(safe-area-inset-left))',
        top: 'max(6px, env(safe-area-inset-top))',
        zIndex: 2147483647,
        pointerEvents: 'none',
        font: '600 11px/1.3 ui-monospace, Menlo, monospace',
        color: '#fff',
        padding: '3px 7px',
        borderRadius: 6,
        maxWidth: '92vw',
        background: 'rgba(0,0,0,.7)',
      }}
    >
      … fps
    </div>
  );
}
