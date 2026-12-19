'use client';

import { useEffect, useState } from 'react';
import { HAND_CSS, HandIcon } from '@/components/interior/Hand';
import { liveSkyDisc, type DiscSpot } from '@/lib/planet/skyDisc';

/**
 * The warp's one-time painted hint (no words, like the meadow's): a small hand taps the planet floating in the sky, with a ripple, three
 * times. Shown once (localStorage 'planet-warp-hint-v1'; ?hint=1 forces it, ?hint=off never), and only after the meadow's own first-run
 * hint has been seen (they never play together): ~5 s after the plaza settles. Any touch dismisses it (the touch still reaches the plaza).
 */
const KEY = 'planet-warp-hint-v1';
const CSS = `
@keyframes wh-tap{0%,100%{transform:translate(0,0) scale(1)}25%{transform:translate(0,5px) scale(.88)}45%{transform:translate(0,0) scale(1)}}
@keyframes wh-ring{0%,100%{opacity:0;transform:scale(.5)}25%{opacity:.85;transform:scale(.8)}70%{opacity:0;transform:scale(1.35)}}
@keyframes wh-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.wh-a{animation:none!important}}
`;
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return '1';
  }
};

export function WarpHint({ n }: { n: number }) {
  const [at, setAt] = useState<DiscSpot | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('hint');
    if (q === 'off' || (q !== '1' && (get(KEY) === '1' || get('meadow-hints-v1') !== '1'))) return;
    let off = 0;
    const t = window.setTimeout(() => {
      const d = liveSkyDisc();
      if (!d) return;
      try {
        localStorage.setItem(KEY, '1');
      } catch {
        /* shown again next time */
      }
      setAt(d);
      off = window.setTimeout(() => setAt(null), 4200);
    }, q === '1' ? 2500 : 5000);
    const done = () => setAt(null);
    window.addEventListener('pointerdown', done, { capture: true });
    return () => (window.clearTimeout(t), window.clearTimeout(off), window.removeEventListener('pointerdown', done, true));
  }, [n]);
  if (!at) return null;
  return (
    <div data-warp-hint aria-hidden style={{ position: 'absolute', left: at.x - at.d / 2, top: at.y - at.d / 2, width: at.d, height: at.d, pointerEvents: 'none', zIndex: 15, animation: 'wh-in .4s both' }}>
      <style>{HAND_CSS + CSS}</style>
      <span className="wh-a" style={{ position: 'absolute', inset: -6, borderRadius: '50%', border: '4px solid #fff6de', animation: 'wh-ring 1.4s ease-out infinite' }} />
      <div className="wh-a" style={{ position: 'absolute', left: at.d / 2 - 14, top: at.d / 2 + 2, animation: 'wh-tap 1.4s ease-in-out infinite' }}>
        <HandIcon />
      </div>
    </div>
  );
}
