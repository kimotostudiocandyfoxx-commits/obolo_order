'use client';

import type { ChatTextFx, GagFx } from '@/lib/talk/chatFx';

/**
 * The ダチ talk's text effects (client 2026-12-08, lib/talk/chatFx.ts): subtle, played once as the newest bubble comes in —
 * sparkle (joy / praise), shake (surprise), a slow fade-in (moved), pop (laughter), a rune glow (magic words), confetti
 * (a celebration). Only transforms and opacity move (cheap on a phone); reduced motion: nothing.
 */
export const BUBBLE_FX_ANIM: Record<ChatTextFx, string | undefined> = {
  sparkle: undefined,
  shake: 'bfx-shake .5s ease-in-out both',
  fade: 'bfx-fade 1.4s ease-out both',
  pop: 'bfx-pop .55s cubic-bezier(.2,1.8,.4,1) both',
  rune: undefined,
  confetti: 'bfx-pop .5s cubic-bezier(.2,1.6,.4,1) both',
};

const SPARKS = [
  { x: -6, y: -8, d: 0, s: 1 },
  { x: 92, y: -10, d: 0.12, s: 0.8 },
  { x: 104, y: 46, d: 0.24, s: 0.7 },
  { x: 40, y: -14, d: 0.32, s: 0.9 },
  { x: -8, y: 70, d: 0.4, s: 0.6 },
];
const CONFETTI = ['#ffd56b', '#ff9fb8', '#8fe3ff', '#c9a0ff', '#9ff0b4', '#ffd56b', '#ff9fb8', '#8fe3ff'];

export function BubbleFx({ fx, gag, mine = false }: { fx?: ChatTextFx; gag?: GagFx; /** the bubble leans right (yours): the symbol sits at its left */ mine?: boolean }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:hidden" data-testid="bubble-fx" data-fx={fx ?? ''} data-gag={gag?.mark ?? ''}>
      <style>{BFX_CSS}</style>
      {fx === 'sparkle' &&
        SPARKS.map((p, k) => (
          <span key={k} className="absolute block h-3 w-3" style={{ left: `${p.x}%`, top: `${p.y}%`, animation: `bfx-spark 1.1s ${p.d}s ease-out both`, scale: String(p.s) }}>
            <svg viewBox="0 0 12 12" className="h-full w-full">
              <path d="M6 0 7.2 4.8 12 6 7.2 7.2 6 12 4.8 7.2 0 6 4.8 4.8Z" fill="#fff6c8" style={{ filter: 'drop-shadow(0 0 3px #ffd56b)' }} />
            </svg>
          </span>
        ))}
      {fx === 'rune' && <span className="absolute -inset-[3px] block rounded-[26px]" style={{ boxShadow: '0 0 0 1.5px rgba(143,227,255,.85), 0 0 18px rgba(143,227,255,.65)', animation: 'bfx-rune 1.6s ease-out both' }} />}
      {fx === 'fade' && <span className="absolute -inset-[2px] block rounded-[26px]" style={{ boxShadow: '0 0 22px rgba(201,160,255,.55)', animation: 'bfx-glow 2.2s ease-out both' }} />}
      {fx === 'confetti' &&
        CONFETTI.map((c, k) => (
          <span key={k} className="absolute top-0 block h-2 w-1.5 rounded-[1px]" style={{ left: `${8 + k * 12}%`, background: c, animation: `bfx-confetti 1.3s ${k * 0.05}s ease-out both`, ['--dx' as string]: `${(k % 2 ? 1 : -1) * (8 + k * 3)}px` }} />
        ))}
      {gag && <GagMark gag={gag} mine={mine} />}
    </span>
  );
}

/** the manga symbols (ギャグ, client 2026-12-08): drawn, never emoji — a sweat drop, an anger mark, shock lines, a heart */
function GagMark({ gag, mine }: { gag: GagFx; mine: boolean }) {
  const side = mine ? { left: '-22px' } : { right: '-22px' };
  return (
    <>
      <span className="absolute -top-5 block h-9 w-9" style={{ ...side, animation: 'bfx-gag .7s cubic-bezier(.2,1.8,.4,1) both' }}>
        {gag.mark === 'sweat' && (
          <svg viewBox="0 0 36 36" className="h-full w-full" style={{ animation: 'bfx-drip 1.6s .5s ease-in both' }}>
            <path d="M18 4C14 12 10 17 10 22a8 8 0 0 0 16 0c0-5-4-10-8-18Z" fill="#bfe6ff" stroke="#2a5d8a" strokeWidth="2" />
            <path d="M14 21a4 4 0 0 0 3 5" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
          </svg>
        )}
        {gag.mark === 'anger' && (
          <svg viewBox="0 0 36 36" className="h-full w-full" style={{ animation: 'bfx-throb .45s ease-in-out 3 alternate' }}>
            <g stroke="#e0322b" strokeWidth="3.5" fill="none" strokeLinecap="round">
              <path d="M8 14q6 0 6-6" />
              <path d="M22 8q0 6 6 6" />
              <path d="M28 22q-6 0-6 6" />
              <path d="M14 28q0-6-6-6" />
            </g>
          </svg>
        )}
        {gag.mark === 'shock' && (
          <svg viewBox="0 0 36 36" className="h-full w-full">
            <g stroke="#fff" strokeWidth="3" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 2px #1a2350)' }}>
              <path d="M18 3v9" />
              <path d="M6 9l6 6" />
              <path d="M30 9l-6 6" />
            </g>
          </svg>
        )}
        {gag.mark === 'heart' && (
          <svg viewBox="0 0 36 36" className="h-full w-full" style={{ animation: 'bfx-throb .5s ease-in-out 2 alternate' }}>
            <path d="M18 30S5 22 5 13a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 9-13 17-13 17Z" fill="#ff9fb8" stroke="#a3335a" strokeWidth="2" />
          </svg>
        )}
        {gag.mark === 'lines' && (
          <svg viewBox="0 0 36 36" className="h-full w-full">
            <g stroke="#cdd8ff" strokeWidth="2" strokeLinecap="round" opacity=".9">
              <path d="M8 4v28" />
              <path d="M14 2v32" />
              <path d="M20 4v28" />
              <path d="M26 2v32" />
            </g>
          </svg>
        )}
      </span>
      {gag.word && (
        <span
          className="absolute -top-7 block whitespace-nowrap text-[22px] leading-none"
          style={{ ...(mine ? { left: '6px' } : { right: '6px' }), fontFamily: "'Dela Gothic One','Zen Maru Gothic',sans-serif", color: '#fff', WebkitTextStroke: '1.4px #1a2350', paintOrder: 'stroke fill', rotate: mine ? '6deg' : '-6deg', animation: 'bfx-word 1.4s cubic-bezier(.2,1.6,.4,1) both' }}
        >
          {gag.word}
        </span>
      )}
    </>
  );
}

const BFX_CSS = `
@keyframes bfx-spark{0%{opacity:0;transform:scale(.2) rotate(0)}35%{opacity:1;transform:scale(1.15) rotate(40deg)}100%{opacity:0;transform:scale(.6) rotate(90deg)}}
@keyframes bfx-rune{0%{opacity:0}25%{opacity:1}100%{opacity:0}}
@keyframes bfx-glow{0%{opacity:0}40%{opacity:1}100%{opacity:0}}
@keyframes bfx-confetti{0%{opacity:0;transform:translate(0,0) rotate(0)}15%{opacity:1}100%{opacity:0;transform:translate(var(--dx),-34px) rotate(260deg)}}
@keyframes bfx-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px) rotate(-1deg)}40%{transform:translateX(5px) rotate(1deg)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
@keyframes bfx-fade{0%{opacity:0;filter:blur(3px)}100%{opacity:1;filter:blur(0)}}
@keyframes bfx-pop{0%{transform:scale(.6)}60%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes bfx-gag{0%{opacity:0;transform:scale(.2)}60%{opacity:1;transform:scale(1.2)}100%{opacity:1;transform:scale(1)}}
@keyframes bfx-drip{0%{transform:translateY(0)}100%{transform:translateY(6px)}}
@keyframes bfx-throb{0%{transform:scale(1)}100%{transform:scale(1.18)}}
@keyframes bfx-word{0%{opacity:0;transform:scale(2.2)}25%{opacity:1;transform:scale(.95)}35%{transform:scale(1.05)}80%{opacity:1}100%{opacity:0;transform:scale(1) translateY(-6px)}}
@media (prefers-reduced-motion: reduce){[data-bfx]{animation:none!important}}
`;
