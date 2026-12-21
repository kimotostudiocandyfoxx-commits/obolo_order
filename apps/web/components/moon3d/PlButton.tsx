'use client';
import type { CSSProperties } from 'react';
import { PL } from '@/lib/bluena/planetariumTheme';

/** the planetarium's round button: a 1 px champagne hairline circle (40 px, a 44 px touch target) around a fine-line glyph in ivory; no fill but a faint dark veil, no shadow, no glow */
export type PlGlyph = 'back' | 'pencil' | 'plus' | 'cross' | 'check';
const P: Record<PlGlyph, string> = { back: 'M13 5L7 11L13 17', pencil: 'M5 17L6 13L14.5 4.5L17.5 7.5L9 16ZM12.5 6.5L15.5 9.5', plus: 'M11 5V17M5 11H17', cross: 'M6 6L16 16M16 6L6 16', check: 'M5 11.5L9.5 16L17 6.5' };
export function PlButton({ glyph, label, onClick, style, size = 40, ...rest }: { glyph: PlGlyph; label: string; onClick: (e: React.MouseEvent) => void; style?: CSSProperties; size?: number } & Record<`data-${string}`, string | number | boolean | undefined>) {
  return (
    <button {...rest} aria-label={label} onClick={onClick} style={{ width: 44, height: 44, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center', flex: 'none', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', ...style }}>
      <span style={{ width: size, height: size, borderRadius: '50%', border: `${PL.hair}px solid ${PL.champagne}`, background: 'rgba(5,5,15,0.55)', display: 'grid', placeItems: 'center', transition: `border-color ${PL.ms}ms ${PL.ease}` }}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d={P[glyph]} fill="none" stroke={PL.ivory} strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </button>
  );
}
