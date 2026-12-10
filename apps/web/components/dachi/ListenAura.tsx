'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { listenHint, LISTEN_WORDS } from '@/lib/mic/listenHint';

/**
 * Client 2026-12-09: new members did not realise the big mic was listening. While it listens:
 *  - the screen dims a little (a soft navy veil, ~30%), clear around the mic and the live words at the bottom, so the
 *    stage and the words stay readable;
 *  - light rises from the orb: fine shafts of light and gold dust that swell and sway with the voice level;
 *  - a small label 「きいてるよ…」 pulses over the orb; after ~2 s of quiet it settles and a tiny hint says
 *    「話しおわったら、もう一度タップ」;
 *  - stop: the veil lifts with a soft shimmer.
 * The veil goes to <body> (the composer around the mic has a backdrop-filter, which would trap a fixed box). Slow phones
 * (thin) and reduced motion get a still glow and the label only.
 */
export function ListenAura({ active, level, thin, size }: { active: boolean; level: number; thin: boolean; size: number }) {
  const [shown, setShown] = useState(active);
  const [lifting, setLifting] = useState(false);
  const quietSince = useRef<number | null>(null);
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (active) {
      setShown(true);
      setLifting(false);
      return;
    }
    if (!shown) return;
    setLifting(true);
    const t = setTimeout(() => (setShown(false), setLifting(false)), 520);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  // quiet for a while → the hint (checked a few times a second; the level itself comes eased from MoonMic)
  useEffect(() => {
    if (!active) return void ((quietSince.current = null), setHint(false));
    const id = setInterval(() => {
      const r = listenHint(quietSince.current, levelRef.current, Date.now());
      quietSince.current = r.quietSince;
      setHint(r.hint);
    }, 250);
    return () => clearInterval(id);
  }, [active]);
  const levelRef = useRef(level);
  levelRef.current = level;
  if (!shown) return null;
  const v = active ? level : 0;
  const calm = thin;
  const veil = (
    <div
      aria-hidden
      data-testid="listen-veil"
      className="pointer-events-none fixed inset-0 z-[15]"
      style={{
        background: 'radial-gradient(ellipse 58% 34% at 50% 96%, rgba(6,9,32,0) 0%, rgba(6,9,32,0) 46%, rgba(6,9,32,.36) 100%)',
        animation: lifting ? 'listen-lift .5s ease-out forwards' : 'listen-dim .45s ease-out both',
      }}
    />
  );
  return (
    <>
      {typeof document !== 'undefined' ? createPortal(veil, document.body) : null}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: size * 2.2, height: size * 2.6, marginTop: -size * 0.55 }}>
        {/* the halo over the orb, breathing with the voice */}
        <span className="absolute left-1/2 top-[58%] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ width: size * (1.15 + v * 0.55), height: size * (1.15 + v * 0.55), background: 'radial-gradient(circle,rgba(255,230,180,.2),rgba(150,165,255,.1) 50%,rgba(150,165,255,0) 70%)', transition: 'width .12s linear, height .12s linear', opacity: lifting ? 0 : 1 }} />
        {/* fine shafts of light rising from the orb (sharp, not blurred blobs), swaying a little with the voice */}
        {!calm &&
          [0, 1, 2, 3, 4].map((k) => (
            <span
              key={`ray${k}`}
              className="listen-ribbon absolute bottom-[40%] left-1/2 origin-bottom"
              style={{
                width: k === 2 ? 2 : 1.2,
                height: size * (0.5 + v * 0.8) * (1 - Math.abs(k - 2) * 0.16),
                marginLeft: (k - 2) * size * 0.13,
                background: `linear-gradient(to top, rgba(255,226,170,0), rgba(255,232,185,${(0.35 + v * 0.45).toFixed(2)}) 35%, rgba(255,255,255,0))`,
                animation: `listen-sway ${2.6 + k * 0.4}s ease-in-out ${k * 0.25}s infinite alternate`,
                transition: 'height .14s linear',
                opacity: lifting ? 0 : 1,
              }}
            />
          ))}
        {!calm &&
          Array.from({ length: 14 }, (_, k) => (
            <span
              key={`mote${k}`}
              className="listen-mote absolute bottom-[42%] rounded-full"
              style={{
                left: `${16 + ((k * 37) % 68)}%`,
                width: 1.5 + (k % 3) * 0.75,
                height: 1.5 + (k % 3) * 0.75,
                background: k % 4 === 3 ? '#dfe5ff' : '#ffe6b0',
                boxShadow: `0 0 4px ${k % 4 === 3 ? '#b6c3ff' : '#ffcf78'}`,
                animation: `listen-rise ${1.8 + (k % 4) * 0.35 - v * 0.6}s linear ${(k * 0.23).toFixed(2)}s infinite`,
                opacity: 0.35 + v * 0.65,
              }}
            />
          ))}
      </span>
      {/* the live words panel already says 「きいてるよ…」; after a quiet stretch a small hint over the orb */}
      {hint && !lifting && (
        <span data-testid="listen-hint" className="pointer-events-none absolute left-1/2 z-[2] -translate-x-1/2 whitespace-nowrap rounded-full border border-[rgba(255,226,160,.45)] bg-[rgba(14,18,52,.7)] px-3 py-0.5 text-[12px] font-bold tracking-[0.08em] text-[#ffeacb] backdrop-blur-[8px]" style={{ top: -6, animation: 'listen-dim .4s ease-out both' }}>
          {LISTEN_WORDS.hint}
        </span>
      )}
      <style>{`
        @keyframes listen-dim { from { opacity: 0 } to { opacity: 1 } }
        @keyframes listen-lift { 0% { opacity: 1; filter: brightness(1) } 40% { filter: brightness(1.35) } 100% { opacity: 0 } }
        @keyframes listen-sway { from { transform: rotate(-6deg) scaleY(.94) } to { transform: rotate(6deg) scaleY(1.05) } }
        @keyframes listen-rise { 0% { transform: translateY(0) scale(.6); opacity: 0 } 15% { opacity: 1 } 100% { transform: translateY(-${Math.round(size * 1.5)}px) scale(1); opacity: 0 } }
        @keyframes listen-pulse { 0%,100% { opacity: .78 } 50% { opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { .listen-ribbon, .listen-mote { display: none } }
      `}</style>
    </>
  );
}
