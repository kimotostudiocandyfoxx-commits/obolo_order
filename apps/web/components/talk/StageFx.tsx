'use client';

import { TALK_REACTION_LABEL, TALK_REACTIONS, type TalkReactionKind } from '@obolo/shared';
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/**
 * client 2026-12-09 — the stage's small overlays (phase 1 of the chat quality push):
 *  - SplitCut: two replies landing together in a group — both faces side by side for a moment, split by a slanted line
 *  - SparkBurst: a double-tap on a line — a burst of sparks where the finger was (a "like")
 *  - ReactionBurst: someone's quick reaction (拍手 / 爆笑 / びっくり / すき) blooms over the stage for everyone
 *  - ReactionBar: the four quick reactions, small, by the composer
 * Line art only (no emoji, no pictures); transforms and opacity; reduced motion keeps them still and short.
 */

export function SplitCut({ left, right, colours, k }: { left: ReactNode; right: ReactNode; colours: [string, string]; k: string | number }) {
  return (
    <div key={k} aria-hidden className="pointer-events-none absolute inset-x-0 top-[13%] z-[30] h-[27%] overflow-hidden" data-testid="split-cut" style={{ animation: 'sfSplit 1.6s ease-in-out both' }}>
      <style href="stage-fx" precedence="default">
        {STAGE_FX_CSS}
      </style>
      <div className="absolute inset-y-0 left-0 w-[54%] overflow-hidden" style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 0 100%)', background: `repeating-linear-gradient(100deg, transparent 0 22px, rgba(255,255,255,.06) 22px 24px), linear-gradient(135deg, ${colours[0]}d9, rgba(11,16,48,.94) 78%)`, animation: 'sfSlideL .38s cubic-bezier(.2,.9,.3,1) both' }}>
        <div className="absolute inset-0">{left}</div>
      </div>
      <div className="absolute inset-y-0 right-0 w-[54%] overflow-hidden" style={{ clipPath: 'polygon(12% 0, 100% 0, 100% 100%, 0 100%)', background: `repeating-linear-gradient(80deg, transparent 0 22px, rgba(255,255,255,.06) 22px 24px), linear-gradient(225deg, ${colours[1]}d9, rgba(11,16,48,.94) 78%)`, animation: 'sfSlideR .38s .06s cubic-bezier(.2,.9,.3,1) both' }}>
        <div className="absolute inset-0">{right}</div>
      </div>
      <span className="absolute inset-x-0 top-0 h-[2px] bg-[#fff6d8]/80" />
      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#fff6d8]/80" />
      <span className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rotate-[6deg] bg-[#fff6d8]" style={{ boxShadow: '0 0 14px 3px rgba(255,236,180,.85)' }} />
    </div>
  );
}

export function SparkBurst({ x, y, k, colour = '#ffe7a8' }: { x: number; y: number; k: string | number; colour?: string }) {
  return (
    <span key={k} aria-hidden className="pointer-events-none fixed z-[60]" style={{ left: x, top: y }} data-testid="spark-burst">
      <style href="stage-fx" precedence="default">
        {STAGE_FX_CSS}
      </style>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className="sfSpark" style={{ ['--a' as string]: `${i * 36}deg`, background: colour, boxShadow: `0 0 8px 2px ${colour}` } as CSSProperties} />
      ))}
      <span className="sfRing" style={{ borderColor: colour }} />
    </span>
  );
}

const REACT_ART: Record<TalkReactionKind, { word: string; colour: string; glyph: ReactNode }> = {
  clap: {
    word: 'パチパチ',
    colour: '#ffd36e',
    glyph: (
      <svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 30l10-14a4 4 0 0 1 6.5 4.6L24 30" />
        <path d="M20 34l12-16a4 4 0 0 1 6.4 4.8L30 36c-4 5-11 6-15 2" />
        <path d="M8 14l3 3M14 8l1 4M22 6l-1 4" />
      </svg>
    ),
  },
  lol: {
    word: 'ドッ',
    colour: '#ffb15c',
    glyph: (
      <svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <circle cx="24" cy="24" r="16" />
        <path d="M15 20q3-4 6 0M27 20q3-4 6 0M15 28q9 9 18 0" />
      </svg>
    ),
  },
  wow: {
    word: 'ビクッ',
    colour: '#8fd6ff',
    glyph: (
      <svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round">
        <path d="M18 8v20M18 36v2M30 8v20M30 36v2" />
      </svg>
    ),
  },
  love: {
    word: 'すき',
    colour: '#ff8fb8',
    glyph: (
      <svg viewBox="0 0 48 48" width="1em" height="1em" fill="currentColor">
        <path d="M24 40S8 30 8 18a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 12-16 22-16 22z" />
      </svg>
    ),
  },
};

export function ReactionBurst({ r, k, name, x = 0.5 }: { r: TalkReactionKind; k: string | number; name?: string; x?: number }) {
  const a = REACT_ART[r];
  return (
    <div key={k} aria-hidden className="pointer-events-none absolute z-[35] -translate-x-1/2" style={{ left: `${x * 100}%`, top: '46%', color: a.colour }} data-testid="reaction-burst" data-r={r}>
      <style href="stage-fx" precedence="default">
        {STAGE_FX_CSS}
      </style>
      <div className="sfReact flex flex-col items-center">
        <span className="text-[64px] drop-shadow-[0_0_14px_currentColor]">{a.glyph}</span>
        <span className="sfReactWord" style={{ WebkitTextStroke: '5px rgba(10,6,24,.85)' }}>
          {a.word}
        </span>
        {name && <span className="mt-0.5 rounded-full bg-black/45 px-2 text-[11px] font-bold text-white/90">{name}</span>}
      </div>
      {r === 'love' &&
        [0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="sfHeart" style={{ left: `${-40 + i * 22}px`, animationDelay: `${i * 0.12}s` } as CSSProperties}>
            {a.glyph}
          </span>
        ))}
    </div>
  );
}

/** the art pack's manga lettering (ドン / キラーン / ズコー …): slammed in by the speaker, a tilt, gone in ~1.4 s */
export function LetterSlam({ src, screen, x, k, delay = 0, reduced }: { src: string; screen: boolean; x: number; k: string; delay?: number; reduced?: boolean }) {
  const tilt = (k.length % 2 ? -1 : 1) * (4 + (k.length % 5));
  // client 2026-12-09 (R73 fixes): the lettering never lands on the words being said — it sits just below the newest
  // line (over the speakers' upper bodies), or above it when there is no room below
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.offsetParent as HTMLElement | null;
    if (!el || !host) return;
    const hr = host.getBoundingClientRect();
    const words = [...document.querySelectorAll<HTMLElement>('[data-lyric-age="0"], [data-testid="chat-lyric"]')]
      .map((n) => n.getBoundingClientRect())
      .filter((r) => r.width > 4 && r.height > 4 && r.bottom > hr.top && r.top < hr.bottom);
    if (!words.length) return;
    const last = words.reduce((m, r) => (r.bottom > m.bottom ? r : m));
    const lh = Math.min(hr.width * 0.56, 360) * 0.42;
    const below = last.bottom - hr.top + 6;
    setTop(below + lh < hr.height * 0.78 ? below : Math.max(8, last.top - hr.top - lh - 6));
  }, [k]);
  return (
    <div key={k} ref={ref} aria-hidden className="pointer-events-none absolute z-[26] -translate-x-1/2" style={{ left: `${Math.min(0.7, Math.max(0.3, x)) * 100}%`, top: top == null ? '52%' : top, width: 'min(56%, 360px)', mixBlendMode: screen ? 'screen' : 'normal' }} data-testid="letter-slam">
      <style href="stage-fx" precedence="default">
        {STAGE_FX_CSS}
      </style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="block w-full" style={{ rotate: `${tilt}deg`, animation: `${reduced ? 'sfLetterFade' : 'sfLetter'} 1.4s ${delay}ms cubic-bezier(.2,1.3,.4,1) both`, filter: screen ? undefined : 'drop-shadow(0 6px 10px rgba(0,0,0,.45))' }} />
    </div>
  );
}

export function ReactionBar({ onReact, disabled, vertical = false }: { onReact: (r: TalkReactionKind) => void; disabled?: boolean; vertical?: boolean }) {
  return (
    <div className={`flex items-center gap-1.5 ${vertical ? 'flex-col' : ''}`} data-testid="reaction-bar">
      {TALK_REACTIONS.map((r) => (
        <button
          key={r}
          type="button"
          disabled={disabled}
          onClick={() => onReact(r)}
          aria-label={TALK_REACTION_LABEL[r]}
          data-testid={`react-${r}`}
          className="grid h-9 w-9 place-items-center rounded-full border border-[rgba(240,210,140,.45)] bg-[rgba(14,18,52,.62)] text-[20px] backdrop-blur-md transition active:scale-90 disabled:opacity-40"
          style={{ color: REACT_ART[r].colour }}
        >
          {REACT_ART[r].glyph}
        </button>
      ))}
    </div>
  );
}

const STAGE_FX_CSS = `
@keyframes sfSplit { 0% { opacity: 0; } 10%, 82% { opacity: 1; } 100% { opacity: 0; } }
@keyframes sfSlideL { from { transform: translateX(-60%); } to { transform: none; } }
@keyframes sfSlideR { from { transform: translateX(60%); } to { transform: none; } }
.sfSpark { position: absolute; left: -3px; top: -3px; width: 6px; height: 6px; border-radius: 50%; transform: rotate(var(--a)) translateY(0); animation: sfSpark .6s cubic-bezier(.2,.8,.3,1) both; }
@keyframes sfSpark { 0% { opacity: 1; transform: rotate(var(--a)) translateY(0) scale(1.2); } 100% { opacity: 0; transform: rotate(var(--a)) translateY(-46px) scale(.3); } }
.sfRing { position: absolute; left: -24px; top: -24px; width: 48px; height: 48px; border: 2px solid; border-radius: 50%; animation: sfRing .5s ease-out both; }
@keyframes sfRing { from { opacity: .9; transform: scale(.2); } to { opacity: 0; transform: scale(1.4); } }
.sfReact { animation: sfReact 1.7s cubic-bezier(.2,1.4,.4,1) both; }
@keyframes sfReact { 0% { opacity: 0; transform: scale(.3) translateY(20px); } 18% { opacity: 1; transform: scale(1.12); } 30% { transform: scale(1); } 80% { opacity: 1; transform: translateY(-10px); } 100% { opacity: 0; transform: translateY(-30px); } }
.sfReactWord { font-family: 'Dela Gothic One', sans-serif; font-size: 26px; letter-spacing: .04em; paint-order: stroke fill; color: currentColor; }
.sfHeart { position: absolute; top: 40px; font-size: 18px; animation: sfHeart 1.4s ease-out both; }
@keyframes sfHeart { 0% { opacity: 0; transform: translateY(0) scale(.4); } 30% { opacity: 1; } 100% { opacity: 0; transform: translateY(-90px) scale(1); } }
@keyframes sfLetter { 0% { opacity: 0; transform: scale(1.9); } 14% { opacity: 1; transform: scale(.94); } 24% { transform: scale(1.03); } 32%, 78% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1.06) translateY(-8px); } }
@keyframes sfLetterFade { 0%, 100% { opacity: 0; } 18%, 78% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .sfSpark, .sfRing, .sfHeart { display: none; } .sfReact { animation: sfFade 1.2s both; } @keyframes sfFade { 0%,100% { opacity: 0; } 20%,80% { opacity: 1; } } }
`;
