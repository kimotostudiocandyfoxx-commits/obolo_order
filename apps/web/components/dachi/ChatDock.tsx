'use client';

import { useId, type Ref } from 'react';
import { SigilMicGlyph, StopGlyph } from './MoonMic';

/**
 * client 2026-12-10 (キーボードとバティ): the talk's bottom-right dock — a small keyboard in the 魔方陣 mic's gold and lapis,
 * and {bati} right beside it (the corner {bati} — components/bati/BatiButton — is drawn into `batiRef` through the talk's
 * show registration, lib/bati/showBati `dock`). Only while the big mic waits: listening / the take's buttons own the row.
 * Centred on the row like the left pair (client 2026-12-10: the keyboard level with Bluena's orb).
 */
export function ChatDock({ onKeys, batiRef }: { onKeys: () => void; batiRef: Ref<HTMLSpanElement> }) {
  return (
    <span className="flex origin-right items-center gap-1 max-[374px]:scale-[.9] md:scale-[1.18]" data-testid="chat-dock">
      <SigilKeysButton onClick={onKeys} />
      <span ref={batiRef} className="relative block h-[76px] w-[54px]" data-testid="bati-dock" />
    </span>
  );
}

/**
 * the keyboard: a small lapis stone in a gold rim, its keys engraved in gold (matches MoonMic). It looks 34 px, but an
 * invisible ring makes the place to press 44 px (client 2026-12-11); on a phone under 375 px the dock is a little smaller so
 * it clears the mic's rune ring.
 */
export function SigilKeysButton({ onClick, label = '文字で送る' }: { onClick: () => void; label?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-testid="chat-keys"
      className="relative grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full transition-transform duration-200 before:absolute before:-inset-[5px] before:rounded-full before:content-[''] active:scale-90 [-webkit-tap-highlight-color:transparent]"
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,.55)]" aria-hidden>
        <defs>
          <linearGradient id={`kg${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff1c4" />
            <stop offset=".35" stopColor="#e9c46f" />
            <stop offset=".7" stopColor="#a8742a" />
            <stop offset="1" stopColor="#f6dc93" />
          </linearGradient>
          <radialGradient id={`kl${id}`} cx=".38" cy=".3" r=".85">
            <stop offset="0" stopColor="#3b4aa8" />
            <stop offset=".55" stopColor="#1a2266" />
            <stop offset="1" stopColor="#0a0f36" />
          </radialGradient>
        </defs>
        <circle cx="20" cy="20" r="18.6" fill={`url(#kl${id})`} stroke={`url(#kg${id})`} strokeWidth="1.8" />
        <circle cx="20" cy="20" r="15.9" fill="none" stroke="#f3d48a" strokeOpacity=".35" strokeWidth=".6" />
        {/* the glass dome */}
        <path d="M8.5 15.5 A13 13 0 0 1 31.5 15.5" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.4" strokeLinecap="round" />
        <g fill="none" stroke={`url(#kg${id})`} strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
          <rect x="10" y="14.5" width="20" height="12" rx="2.4" />
          <path d="M13.3 18h.01M16.8 18h.01M20.3 18h.01M23.8 18h.01M27 18h.01M14.6 21.2h.01M18.1 21.2h.01M21.6 21.2h.01M25.4 21.2h.01" strokeWidth="1.7" />
          <path d="M15.2 24h9.6" />
        </g>
      </svg>
    </button>
  );
}

/**
 * client 2026-12-11 (every mic is the 魔方陣 one): the small inline mic — the same lapis stone in a gold rim as the
 * keyboard beside it, holding the big mic's engraved glyph (the seal while listening). Tap on, tap off. The press area is
 * at least 44 px whatever `size` it is drawn at.
 */
export function SigilMicSmall({ onClick, active = false, label, size = 40, testId, disabled }: { onClick: () => void; active?: boolean; label: string; size?: number; testId?: string; disabled?: boolean }) {
  const id = useId().replace(/:/g, '');
  const scale = (size * 0.62) / 76;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      data-testid={testId}
      style={{ width: size, height: size }}
      className="relative grid shrink-0 place-items-center rounded-full transition-transform duration-200 before:absolute before:-inset-[max(0px,calc((44px-100%)/2))] before:rounded-full before:content-[''] active:scale-90 disabled:opacity-40 [-webkit-tap-highlight-color:transparent]"
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,.55)]" aria-hidden>
        <defs>
          <linearGradient id={`sg${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff1c4" />
            <stop offset=".35" stopColor="#e9c46f" />
            <stop offset=".7" stopColor="#a8742a" />
            <stop offset="1" stopColor="#f6dc93" />
          </linearGradient>
          <radialGradient id={`sl${id}`} cx=".38" cy=".3" r=".85">
            <stop offset="0" stopColor={active ? '#5a4aa8' : '#3b4aa8'} />
            <stop offset=".55" stopColor="#1a2266" />
            <stop offset="1" stopColor="#0a0f36" />
          </radialGradient>
        </defs>
        <circle cx="20" cy="20" r="18.6" fill={`url(#sl${id})`} stroke={`url(#sg${id})`} strokeWidth="1.8" />
        <circle cx="20" cy="20" r="15.9" fill="none" stroke="#f3d48a" strokeOpacity={active ? '.7' : '.35'} strokeWidth=".6" />
        <path d="M8.5 15.5 A13 13 0 0 1 31.5 15.5" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      {active && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-[rgba(240,205,130,.22)] motion-reduce:animate-none" />}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 block leading-[0]" style={{ transform: `translate(-50%,-50%) scale(${scale.toFixed(3)})` }}>
        {active ? <StopGlyph /> : <SigilMicGlyph />}
      </span>
    </button>
  );
}

/**
 * client 2026-12-11 (no emoji in our own UI): the small drawn sigil-mic mark for lines and labels (a voice message in a
 * chat preview, who is singing at the needle, 〔測る〕) — 1em tall, the 魔方陣 mic's gold
 */
export function MicMark({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 18" className={`inline-block h-[1em] w-[0.9em] shrink-0 align-[-0.12em] ${className}`} fill="none" stroke="#e9c46f" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" data-icon="mic-mark">
      <rect x="5" y="1.2" width="6" height="9.2" rx="3" />
      <path d="M2.6 8.2a5.4 5.4 0 0 0 10.8 0" />
      <path d="M8 13.6v2.6M5 16.4h6" />
      <path d="M8 4.2v0.01" strokeWidth={1.4} />
    </svg>
  );
}
