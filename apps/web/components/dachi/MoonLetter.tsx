'use client';

/**
 * 月の便り (client 2026-12-08): a small sealed moon-letter — a pearly envelope with a gold crescent seal, glowing softly.
 * It marks a ダチ who sent something not heard yet (above their head on the plaza, at the end of their row in the list).
 * Drawn in SVG (no picture to load); `bob` floats it gently (off with reduced motion).
 */
export function MoonLetter({ size = 22, label, bob = false, className = '' }: { size?: number; label?: string; bob?: boolean; className?: string }) {
  return (
    <span
      className={`relative inline-block shrink-0 ${bob ? 'motion-safe:animate-[moon-letter-bob_2.4s_ease-in-out_infinite]' : ''} ${className}`}
      style={{ width: size, height: size * 0.78, filter: 'drop-shadow(0 0 6px rgba(255,214,140,.85)) drop-shadow(0 2px 3px rgba(0,0,0,.45))' }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <style>{'@keyframes moon-letter-bob{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-4px) rotate(3deg)}}'}</style>
      <svg viewBox="0 0 32 25" className="h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="ml-paper" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fffaf0" />
            <stop offset="1" stopColor="#e6dcf5" />
          </linearGradient>
          <radialGradient id="ml-seal" cx="0.4" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#fff1c2" />
            <stop offset="0.55" stopColor="#e2b04f" />
            <stop offset="1" stopColor="#9a6a1f" />
          </radialGradient>
        </defs>
        <rect x="1" y="1" width="30" height="23" rx="3.5" fill="url(#ml-paper)" stroke="#d9c38a" strokeWidth="1" />
        <path d="M1.8 3 L16 14 L30.2 3" fill="none" stroke="#c9b27a" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="16" cy="14" r="5.4" fill="url(#ml-seal)" stroke="#7d5516" strokeWidth=".6" />
        {/* the crescent pressed into the seal */}
        <path d="M17.9 11.3a3.3 3.3 0 1 0 0 5.4a2.6 2.6 0 1 1 0-5.4z" fill="#7d5516" opacity=".75" />
      </svg>
    </span>
  );
}
