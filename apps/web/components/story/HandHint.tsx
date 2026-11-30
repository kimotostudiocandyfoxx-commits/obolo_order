'use client';

/**
 * M-R366 (D04-S003): a hand that shows what to do, with no words — a pointing finger that taps (`tap`), or drags a little
 * to the side and back (`drag`), with a soft ring where the fingertip lands. Placed by its fingertip (`x`, `y` in px of
 * its parent). Never in the way of a touch. Reduced motion: it stands still.
 */
export function HandHint({ x, y, kind = 'tap', size = 64, testId = 'hand-hint' }: { x: number | string; y: number | string; kind?: 'tap' | 'drag'; size?: number; testId?: string }) {
  return (
    <div className="pointer-events-none absolute z-[210]" style={{ left: x, top: y, width: 0, height: 0 }} data-testid={testId} data-kind={kind} aria-hidden>
      <span className="hand-ring absolute rounded-full" style={{ width: size * 0.9, height: size * 0.9, left: -size * 0.45, top: -size * 0.45 }} />
      <span className={`absolute ${kind === 'drag' ? 'hand-drag' : 'hand-tap'}`} style={{ left: -size * 0.3, top: -size * 0.06, width: size, height: size }}>
        <svg viewBox="0 0 64 64" width={size} height={size} style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.55)) drop-shadow(0 0 10px rgba(180,230,255,.55))' }}>
          {/* a pointing hand, the index finger up-left (its tip at the svg's 19,4) */}
          <path
            d="M19 6c2.6 0 4.6 2 4.6 4.6v17.2l2.2-.6c.3-2.3 2.2-3.9 4.5-3.9 2.2 0 4 1.5 4.5 3.6 1-.9 2.3-1.4 3.7-1.4 2.4 0 4.4 1.7 4.8 4 .9-.6 1.9-.9 3-.9 3 0 5.3 2.4 5.3 5.3v9.8c0 8.6-7 15.6-15.6 15.6h-3.4c-5.2 0-10-2.7-12.8-7.1l-9.4-14.6c-1.2-1.9-.7-4.4 1.1-5.7 1.9-1.4 4.5-1 5.9.8l2.4 3.1V10.6C14.4 8 16.4 6 19 6z"
            fill="#fff8ea"
            stroke="#2a1a3a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M26 33v7M33 31v9M40 32v8" stroke="#2a1a3a" strokeWidth="1.6" strokeLinecap="round" opacity=".45" />
        </svg>
      </span>
    </div>
  );
}
