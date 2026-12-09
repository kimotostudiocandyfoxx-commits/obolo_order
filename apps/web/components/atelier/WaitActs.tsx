'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { WaitAct } from '@/lib/atelier/waitShow';

/**
 * Client 2026-12-09: {bati} keeps you company while a work is made (lib/atelier/waitShow.ts picks the act). Each act is
 * a motion of his whole figure (transforms only, on his own picture — no new paintings) and a few drawn props around
 * it: sparks from raised hands, the dance's sparkle trail, a pair of dumbbells with a sweat drop, a brush painting ink
 * strokes in the air, a conductor's baton with notes, a film camera with its handle turning. The props sit in a frame
 * of the talk figures' shared canvas (1320 × 900, the figure from about 21% to 79% across, head at about 20% down), so
 * they meet his hands on any {bati}. Reduced motion: still props, no motion.
 */

const CSS = `
@keyframes wa-cast{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-2.5%) scale(1.02)}}
@keyframes wa-dance{0%,100%{transform:rotate(0) translateY(0)}20%{transform:rotate(-7deg) translateY(-3%)}40%{transform:rotate(0) translateY(0) scaleX(1.03)}60%{transform:rotate(7deg) translateY(-3%)}80%{transform:rotate(0) translateY(-1%) scaleX(.98)}}
@keyframes wa-lift{0%,100%{transform:scaleY(1) scaleX(1)}45%{transform:scaleY(.94) scaleX(1.04)}60%{transform:scaleY(1.03) scaleX(.98)}}
@keyframes wa-bell{0%,100%{transform:translateY(0) rotate(var(--r,0deg))}45%{transform:translateY(-34%) rotate(var(--r,0deg))}60%{transform:translateY(-40%) rotate(var(--r,0deg))}}
@keyframes wa-sweat{0%{opacity:0;transform:translate(0,0) scale(.6)}20%{opacity:1}100%{opacity:0;transform:translate(10%,60%) scale(1)}}
@keyframes wa-effort{0%,100%{opacity:0;transform:scale(.6)}40%,60%{opacity:1;transform:scale(1)}}
@keyframes wa-sway{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@keyframes wa-brush{0%,100%{transform:rotate(-28deg)}50%{transform:rotate(22deg)}}
@keyframes wa-ink{0%{stroke-dashoffset:100;opacity:0}15%{opacity:1}70%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
@keyframes wa-baton{0%,100%{transform:rotate(-30deg)}25%{transform:rotate(10deg)}50%{transform:rotate(-12deg)}75%{transform:rotate(26deg)}}
@keyframes wa-note{0%{opacity:0;transform:translate(0,0) rotate(0) scale(.6)}20%{opacity:1}100%{opacity:0;transform:translate(var(--dx),-120%) rotate(var(--rt)) scale(1.1)}}
@keyframes wa-crank{to{transform:rotate(360deg)}}
@keyframes wa-reel{to{transform:rotate(360deg)}}
@keyframes wa-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.6%)}}
@keyframes wa-spark{0%{opacity:0;transform:translate(0,0) scale(.4)}25%{opacity:1}100%{opacity:0;transform:translate(var(--sx),var(--sy)) scale(1)}}
@keyframes wa-trail{0%{opacity:0;transform:rotate(var(--a)) translateX(var(--r)) scale(.4)}30%{opacity:1}100%{opacity:0;transform:rotate(calc(var(--a) + 120deg)) translateX(var(--r)) scale(1)}}
`;

/** the motion of his whole figure for an act (on the figure's wrapper, origin at his feet) */
export function waitActBody(act: WaitAct, reduced: boolean): CSSProperties | undefined {
  if (reduced) return undefined;
  switch (act) {
    case 'cast':
      return { animation: 'wa-cast 2.4s ease-in-out infinite', transformOrigin: '50% 100%' };
    case 'dance':
      return { animation: 'wa-dance 1.9s ease-in-out infinite', transformOrigin: '50% 85%' };
    case 'dumbbell':
      return { animation: 'wa-lift 1.5s ease-in-out infinite', transformOrigin: '50% 100%' };
    case 'brush':
      return { animation: 'wa-sway 2.2s ease-in-out infinite', transformOrigin: '50% 100%' };
    case 'conduct':
      return { animation: 'wa-sway 1.2s ease-in-out infinite', transformOrigin: '50% 100%' };
    case 'crank':
      return { animation: 'wa-bob 1.1s ease-in-out infinite', transformOrigin: '50% 100%' };
  }
}

/**
 * a frame of the figure's canvas (so the props meet his hands): bottom-centred; a wide figure (the talk looks' shared
 * 1320 × 900 canvas, a round {bati}) stands at 58% of its box's height (Figure.tsx)
 */
function Frame({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 z-[3] block -translate-x-1/2" style={{ height: '58%', aspectRatio: '1320 / 900' }}>
      {children}
    </span>
  );
}

const at = (x: number, y: number, w: number, extra: CSSProperties = {}): CSSProperties => ({ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, ...extra });

function Dumbbell({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 100 40" className="block h-auto w-full overflow-visible drop-shadow-[0_2px_3px_rgba(0,0,0,.5)]">
      <rect x="22" y="16" width="56" height="8" rx="3" fill="#cfd5e6" stroke="#2a2f4a" strokeWidth="2" />
      {[4, 16].map((x) => (
        <rect key={`l${x}`} x={x} y={x === 4 ? 4 : 8} width="12" height={x === 4 ? 32 : 24} rx="3" fill="#3b4266" stroke="#1a1e33" strokeWidth="2" />
      ))}
      {[72, 84].map((x) => (
        <rect key={`r${x}`} x={x} y={x === 84 ? 4 : 8} width="12" height={x === 84 ? 32 : 24} rx="3" fill="#3b4266" stroke="#1a1e33" strokeWidth="2" />
      ))}
      <rect x="8" y="8" width="3" height="10" rx="1.5" fill={color} opacity=".7" />
      <rect x="88" y="8" width="3" height="10" rx="1.5" fill={color} opacity=".7" />
    </svg>
  );
}

function Note({ k, color }: { k: number; color: string }) {
  return (
    <svg viewBox="0 0 20 28" className="block h-auto w-full overflow-visible" style={{ filter: `drop-shadow(0 0 4px ${color})` }}>
      {k % 2 ? (
        <path d="M6 22a4 3 0 1 1-1-6V3l12-3v18a4 3 0 1 1-1-6V5L6 7.6Z" fill="#fff7dc" />
      ) : (
        <path d="M8 22a4 3 0 1 1-1-6V2c3 1 7 3 8 8-2-2-4-3-7-3Z" fill="#fff7dc" />
      )}
    </svg>
  );
}

/** the props of an act, around his figure (2026-12-09: about 1.45× bigger, readable on a phone) */
export function WaitActProps({ act, color, reduced }: { act: WaitAct; color: string; reduced: boolean }) {
  const glow = `0 0 10px 3px ${color}`;
  const anim = (a: string) => (reduced ? undefined : a);
  return (
    <>
      <style>{CSS}</style>
      <Frame>
        {act === 'cast' &&
          // sparks rising from his raised hands toward the bowl behind him
          [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <span key={k} className="block rounded-full bg-white" style={{ ...at(k % 2 ? 72 : 28, 38 + (k % 3) * 4, 1.4), aspectRatio: '1', boxShadow: glow, ['--sx' as string]: `${(k % 2 ? -1 : 1) * (40 + (k % 3) * 30)}%`, ['--sy' as string]: `${-220 - (k % 4) * 60}%`, animation: anim(`wa-spark 1.6s ease-out ${(k * 0.2).toFixed(2)}s infinite`), opacity: reduced ? 0.8 : 0 }} />
          ))}
        {act === 'dance' &&
          !reduced &&
          [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <span key={k} className="block rounded-full bg-white" style={{ ...at(50, 55, 1.3), aspectRatio: '1', boxShadow: glow, ['--a' as string]: `${k * 45}deg`, ['--r' as string]: `${700 + (k % 3) * 240}%`, animation: `wa-trail 1.8s ${k * 0.22}s ease-out infinite`, opacity: 0 }} />
          ))}
        {act === 'dumbbell' && (
          <>
            {/* a pair, one in each hand, going up and down with his effort */}
            <span style={{ ...at(-8, 46, 40), ['--r' as string]: '-12deg', animation: anim('wa-bell 1.5s ease-in-out infinite') }}>
              <Dumbbell color={color} />
            </span>
            <span style={{ ...at(66, 46, 40), ['--r' as string]: '12deg', animation: anim('wa-bell 1.5s ease-in-out infinite') }}>
              <Dumbbell color={color} />
            </span>
            {/* a sweat drop by his head, and the effort marks */}
            <svg viewBox="0 0 10 14" style={{ ...at(70, 12, 7), animation: anim('wa-sweat 1.5s ease-in infinite') }} className="overflow-visible">
              <path d="M5 0C7 4 10 7 10 9.5A5 4.5 0 0 1 0 9.5C0 7 3 4 5 0Z" fill="#bfe8ff" stroke="#3a7fb5" strokeWidth=".8" />
            </svg>
            <svg viewBox="0 0 40 30" style={{ ...at(16, 2, 16), animation: anim('wa-effort 1.5s ease-in-out infinite') }} className="overflow-visible">
              {[0, 1, 2].map((k) => (
                <path key={k} d={`M${6 + k * 12} ${26 - k * 4}L${2 + k * 12} ${6 + k * 2}`} stroke="#fff4c8" strokeWidth="3.4" strokeLinecap="round" />
              ))}
            </svg>
          </>
        )}
        {act === 'brush' && (
          <>
            {/* a big brush in his right hand, painting strokes of ink in the air */}
            <span style={{ ...at(66, -4, 20, { transformOrigin: '50% 95%', animation: anim('wa-brush 2.2s ease-in-out infinite') }) }}>
              <svg viewBox="0 0 20 80" className="block h-auto w-full overflow-visible drop-shadow-[0_2px_3px_rgba(0,0,0,.5)]">
                <rect x="8" y="22" width="4" height="56" rx="2" fill="#8a5a33" stroke="#3b2414" strokeWidth="1" />
                <rect x="6.5" y="18" width="7" height="7" rx="1" fill="#d9c27a" />
                <path d="M6 18C6 8 9 2 10 0C11 2 14 8 14 18Z" fill={color} stroke="#1a1e33" strokeWidth="1" />
              </svg>
            </span>
            <svg viewBox="0 0 100 60" style={at(56, -18, 52)} className="overflow-visible">
              {[0, 1, 2].map((k) => (
                <path key={k} d={['M10 40C30 10 60 50 90 18', 'M14 52C40 30 62 58 86 34', 'M20 22C40 4 70 28 80 8'][k]} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray="100" style={{ filter: `drop-shadow(0 0 4px ${color})`, animation: anim(`wa-ink 2.2s ease-out ${k * 0.7}s infinite`), opacity: reduced ? 0.7 : 0 }} />
              ))}
            </svg>
          </>
        )}
        {act === 'conduct' && (
          <>
            {/* a conductor's baton, and notes floating up off its tip */}
            <span style={{ ...at(70, 4, 8, { transformOrigin: '50% 100%', animation: anim('wa-baton 1.2s ease-in-out infinite') }) }}>
              <svg viewBox="0 0 6 60" className="block h-auto w-full overflow-visible">
                <rect x="2" y="0" width="2" height="48" rx="1" fill="#fffdf2" style={{ filter: `drop-shadow(0 0 3px ${color})` }} />
                <rect x="1" y="46" width="4" height="14" rx="2" fill="#3b2b5a" />
              </svg>
            </span>
            {[0, 1, 2, 3].map((k) => (
              <span key={k} style={{ ...at(60 + (k % 2) * 14, 2, 9), ['--dx' as string]: `${(k % 2 ? 1 : -1) * (60 + k * 30)}%`, ['--rt' as string]: `${(k % 2 ? 1 : -1) * 24}deg`, animation: anim(`wa-note 2.4s ease-out ${k * 0.6}s infinite`), opacity: reduced ? 0.8 : 0 }}>
                <Note k={k} color={color} />
              </span>
            ))}
          </>
        )}
        {act === 'crank' && (
          <>
            {/* an old film camera on a stand beside him; he turns its handle, the reels spin */}
            <span style={at(70, 18, 46)}>
              <svg viewBox="0 0 100 110" className="block h-auto w-full overflow-visible drop-shadow-[0_3px_4px_rgba(0,0,0,.55)]">
                <path d="M50 70L30 110M50 70L70 110M50 70V110" stroke="#2a2f4a" strokeWidth="3" />
                <rect x="20" y="42" width="56" height="30" rx="4" fill="#3b4266" stroke="#1a1e33" strokeWidth="2" />
                <path d="M76 50L94 44V70L76 64Z" fill="#2a2f4a" stroke="#1a1e33" strokeWidth="2" />
                <circle cx="92" cy="57" r="4" fill={color} opacity=".9" />
                {[32, 62].map((cx) => (
                  <g key={cx} style={{ transformOrigin: `${cx}px 26px`, animation: anim('wa-reel 1.6s linear infinite') }}>
                    <circle cx={cx} cy="26" r="15" fill="#2a2f4a" stroke="#cfd5e6" strokeWidth="2" />
                    {[0, 120, 240].map((a) => (
                      <circle key={a} cx={cx + 8 * Math.cos((a * Math.PI) / 180)} cy={26 + 8 * Math.sin((a * Math.PI) / 180)} r="3.2" fill="#cfd5e6" />
                    ))}
                  </g>
                ))}
                <g style={{ transformOrigin: '20px 58px', animation: anim('wa-crank 1.1s linear infinite') }}>
                  <path d="M20 58H6V68" stroke="#d9c27a" strokeWidth="3.4" strokeLinecap="round" fill="none" />
                  <circle cx="6" cy="68" r="3" fill="#d9c27a" />
                </g>
              </svg>
            </span>
          </>
        )}
      </Frame>
    </>
  );
}
