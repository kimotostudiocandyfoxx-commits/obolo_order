import type { CSSProperties } from 'react';
import type { AcGlyph } from '@/lib/acHome/stages';

/**
 * The planet's magic over an open palm — a placeholder until the items are designed (step 4: bigger, more mystical): a
 * soft glow of the planet's colour around a small light glyph, bobbing gently.
 */
const GLYPH: Record<AcGlyph, string> = {
  crystal: 'M12 2l5 7-5 13-5-13z M7 9h10',
  leaf: 'M5 19C5 10 11 4 20 4c0 9-6 15-15 15z M5 19l9-9',
  note: 'M9 18V6l10-2v12 M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0z M19 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0z',
  star: 'M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z',
  ring: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14z M2 12c4-3 16-3 20 0',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7c1 2 2 3 3 3c0-3-1-5 0-8z',
  drop: 'M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z',
  spark: 'M12 2v20 M2 12h20 M5 5l14 14 M19 5L5 19',
};

export function AcItem({ glyph, glow, size, style }: { glyph: AcGlyph; glow: string; size: number; style?: CSSProperties }) {
  return (
    <span className="ac-bob pointer-events-none absolute grid place-items-center" style={{ width: size, height: size, ...style }} data-testid="ac-item" aria-hidden>
      <i className="ac-twinkle absolute inset-[-45%] rounded-full" style={{ background: `radial-gradient(circle, ${glow}cc 0%, ${glow}55 35%, transparent 70%)` }} />
      <svg viewBox="0 0 24 24" className="relative h-[70%] w-[70%]" fill="rgba(255,255,255,.35)" stroke="#fffaf0" strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 4px ${glow})` }}>
        <path d={GLYPH[glyph]} />
      </svg>
    </span>
  );
}
